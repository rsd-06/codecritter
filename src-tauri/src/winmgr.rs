//! (Named winmgr, not windows: that would shadow the `windows` crate.)
//! Overlay + settings windows: creation, positioning, dragging, scale, visibility, peek bounds.
//!
//! All coordinates handled here are PHYSICAL pixels (screen space). The overlay's logical size is
//! `128*scale x 112*scale` (the renderer's stage), multiplied by the monitor scale factor.
//! `settings.position` is `{displayId, x, y}` with physical x/y and displayId always 0 (Tauri has no
//! stable monitor ids); on restore the saved point is mapped to whichever monitor contains it.

use crate::motion::{self, After, Crit, FrameIn, Motion, Pose};
pub use crate::motion::{clamp_rect, Rect};
use crate::state::AppState;
use crate::store;
use serde::Serialize;
use serde_json::json;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
#[cfg(not(windows))]
use tauri::PhysicalSize;
use tauri::{
    AppHandle, Emitter, Manager, Monitor, PhysicalPosition, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};

pub const OVERLAY: &str = "overlay";
pub const SETTINGS: &str = "settings";
pub const STAGE_W: f64 = 128.0;
pub const STAGE_H: f64 = 112.0;

/// WebView2 browser args (shared by every window: the first-created environment wins). Keeps the
/// Chromium footprint small: no GPU process, one renderer, no background services. The first
/// `--disable-features` group is Tauri's own default and must be kept.
#[cfg(windows)]
const WEBVIEW2_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,CalculateNativeWinOcclusion,Translate,MediaRouter,OptimizationHints,msEdgeShopping,msWebAssist,msEdgeRewards,AutofillServerCommunication,BackForwardCache,NetworkServiceSandbox,AudioServiceOutOfProcess --disable-gpu --in-process-gpu --disable-background-networking --disable-component-update --disable-breakpad --disable-site-isolation-trials --renderer-process-limit=1 --enable-low-end-device-mode --disable-extensions --no-pings --autoplay-policy=no-user-gesture-required --js-flags=--max-old-space-size=64,--lite-mode";

/// `WEBVIEW2_ARGS` plus dev-only extras from `CRITTER_WEBVIEW_EXTRA_ARGS` (e.g. `--remote-debugging-port=9333`).
/// WebView2 also honours its own WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS env var; combining here keeps the
/// built-in flags (notably the autoplay policy the click-through overlay needs for sound) in every case.
#[cfg(windows)]
fn webview2_args() -> String {
    combine_args(WEBVIEW2_ARGS, std::env::var("CRITTER_WEBVIEW_EXTRA_ARGS").ok().as_deref())
}

#[cfg(any(windows, test))]
fn combine_args(base: &str, extra: Option<&str>) -> String {
    match extra.map(str::trim).filter(|e| !e.is_empty()) {
        Some(e) => format!("{base} {e}"),
        None => base.to_string(),
    }
}

/// Fixed WebView2 profile folder (`%LOCALAPPDATA%\<identifier>\webview`), shared by both windows.
/// Without it WebView2 would create `<exe>.WebView2` next to the executable (inside the install dir).
#[cfg(windows)]
fn webview_data_dir(app: &AppHandle) -> Option<std::path::PathBuf> {
    let d = app.path().app_local_data_dir();
    if std::env::var_os("CRITTER_DEBUG").is_some() {
        eprintln!("[windows] webview data dir: {d:?}");
    }
    d.ok().map(|d| d.join("webview"))
}

/// Horizontal gap kept free right of the overlay (Windows leaves room for the tray clock), in
/// logical px (scaled by the caller).
pub fn default_margin(windows: bool) -> i32 {
    if windows {
        260
    } else {
        24
    }
}

/// Default spot: bottom of the work area, `margin` px from its right edge.
pub fn default_rect_for(work: Rect, size: (i32, i32), margin: i32) -> Rect {
    clamp_rect(
        Rect { x: work.x + work.w - size.0 - margin, y: work.y + work.h - size.1, w: size.0, h: size.1 },
        work,
    )
}

pub fn overlay_logical(scale: i64) -> (f64, f64) {
    ((STAGE_W * scale as f64).round(), (STAGE_H * scale as f64).round())
}

fn physical(logical: (f64, f64), sf: f64) -> (i32, i32) {
    ((logical.0 * sf).round() as i32, (logical.1 * sf).round() as i32)
}

fn work_rect(m: &Monitor) -> Rect {
    let a = m.work_area();
    Rect { x: a.position.x, y: a.position.y, w: a.size.width as i32, h: a.size.height as i32 }
}

fn monitor_at(app: &AppHandle, x: f64, y: f64) -> Option<Monitor> {
    app.monitor_from_point(x, y).ok().flatten().or_else(|| app.primary_monitor().ok().flatten())
}

pub fn overlay(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window(OVERLAY)
}

/// Emit an event to the overlay webview only (use `app.emit` to reach every window).
pub fn emit_overlay<S: Serialize + Clone>(app: &AppHandle, event: &str, payload: S) {
    let _ = app.emit_to(OVERLAY, event, payload);
}

fn win_rect(w: &WebviewWindow) -> Option<Rect> {
    let p = w.outer_position().ok()?;
    let s = w.outer_size().ok()?;
    Some(Rect { x: p.x, y: p.y, w: s.width as i32, h: s.height as i32 })
}

fn locked(app: &AppHandle) -> bool {
    app.state::<AppState>().peek_locked.load(Ordering::Relaxed)
}

pub fn persist_position(app: &AppHandle) {
    if locked(app) {
        return;
    }
    let Some(r) = overlay(app).and_then(|w| win_rect(&w)) else { return };
    let cur = store::get_ptr(app, "/position");
    if cur.get("x").and_then(|v| v.as_i64()) == Some(r.x as i64)
        && cur.get("y").and_then(|v| v.as_i64()) == Some(r.y as i64)
    {
        return;
    }
    store::update(app, json!({ "position": { "displayId": 0, "x": r.x, "y": r.y } }));
}

pub fn create_overlay(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let scale = store::scale(app);
    let (lw, lh) = overlay_logical(scale);

    let saved = store::get_ptr(app, "/position");
    let saved_xy = saved.get("x").and_then(|v| v.as_f64()).zip(saved.get("y").and_then(|v| v.as_f64()));
    let monitor = match saved_xy {
        Some((x, y)) => monitor_at(app, x, y),
        None => app.primary_monitor().ok().flatten(),
    };
    let rect = monitor.as_ref().map(|m| {
        let sf = m.scale_factor();
        let size = physical((lw, lh), sf);
        let work = work_rect(m);
        match saved_xy {
            Some((x, y)) => clamp_rect(Rect { x: x as i32, y: y as i32, w: size.0, h: size.1 }, work),
            None => {
                let margin = (default_margin(cfg!(windows)) as f64 * sf).round() as i32;
                default_rect_for(work, size, margin)
            }
        }
    });

    let mut b = WebviewWindowBuilder::new(app, OVERLAY, WebviewUrl::App("overlay/index.html".into()))
        .title("CodeCritter")
        .inner_size(lw, lh)
        .transparent(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        .shadow(false)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .visible_on_all_workspaces(true)
        .visible(false);
    if let Some(r) = rect {
        b = b.position(r.x as f64, r.y as f64);
    }
    #[cfg(windows)]
    {
        b = b.additional_browser_args(&webview2_args());
        if let Some(d) = webview_data_dir(app) {
            b = b.data_directory(d);
        }
    }
    let win = b.build()?;
    #[cfg(target_os = "linux")]
    crate::platform::linux::tune_webview(&win);
    if let Some(r) = rect {
        let _ = win.set_position(PhysicalPosition::new(r.x, r.y));
    }
    // Show BEFORE click-through: on Linux the GDK window only exists once realized, and tao unwraps it
    // (panic) when set_ignore_cursor_events runs first. A hidden start applies it on the first show.
    if !crate::state::is_hidden(app) {
        let _ = win.show();
        reset_click_through(app, &win);
    }
    Ok(win)
}

/* ---- window motion: one animator thread for every move (drag, settle, peek, scale, takeover) ---- */

/// Display-rate frame while something moves; the thread parks on a condvar when idle (zero CPU).
const FRAME: Duration = Duration::from_micros(16_667);
/// A drop within this many logical px of the work-area bottom lands on it.
const FLOOR_SNAP: f64 = 40.0;

fn reduced_motion(app: &AppHandle) -> bool {
    store::get_ptr(app, "/reducedMotion").as_bool().unwrap_or(false)
}

/// Whole-number stage scale the window currently has.
fn cur_scale(r: Rect, sf: f64) -> i64 {
    ((r.w as f64 / (STAGE_W * sf)).round() as i64).max(1)
}

fn motion_idle(app: &AppHandle) -> bool {
    matches!(*app.state::<AppState>().motion.lock(), Motion::Idle)
}

/// Move + resize in one step so the window never shows an intermediate frame (no flicker).
#[cfg(windows)]
fn place(_app: &AppHandle, w: &WebviewWindow, r: Rect, resize: bool) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER,
    };
    let Ok(h) = w.hwnd() else { return };
    let mut flags = SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOOWNERZORDER | SWP_ASYNCWINDOWPOS;
    if !resize {
        flags |= SWP_NOSIZE;
    }
    // SAFETY: plain SetWindowPos on our own top-level window; ASYNC posts it to the owning thread.
    unsafe {
        let _ = SetWindowPos(HWND(h.0 as _), None, r.x, r.y, r.w, r.h, flags);
    }
}

/// macOS / Linux: size and position are applied back to back on the main thread, inside one run-loop
/// turn, so the compositor sees a single change.
#[cfg(not(windows))]
fn place(app: &AppHandle, w: &WebviewWindow, r: Rect, resize: bool) {
    let w = w.clone();
    let _ = app.run_on_main_thread(move || {
        if resize {
            let _ = w.set_size(PhysicalSize::new(r.w.max(1) as u32, r.h.max(1) as u32));
        }
        let _ = w.set_position(PhysicalPosition::new(r.x, r.y));
    });
}

/// Re-assert the overlay's place at the top of the topmost band (no move, no activation).
#[cfg(windows)]
fn raise_topmost(w: &WebviewWindow) {
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    };
    let Ok(h) = w.hwnd() else { return };
    // SAFETY: z-order only change on our own top-level window, posted to its thread.
    unsafe {
        let _ = SetWindowPos(
            HWND(h.0 as _),
            Some(HWND_TOPMOST),
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS,
        );
    }
}

/// macOS keeps the overlay at its status-window level and X11 WMs keep _NET_WM_STATE_ABOVE; nothing to do.
#[cfg(not(windows))]
fn raise_topmost(_w: &WebviewWindow) {}

/// Start a motion (replaces the current one) and make sure the animator runs.
fn set_motion(app: &AppHandle, m: Motion) {
    let st = app.state::<AppState>();
    *st.motion.lock() = m;
    st.motion_cv.notify_all();
    if !st.animator.swap(true, Ordering::AcqRel) {
        let app = app.clone();
        let _ = std::thread::Builder::new().name("window-motion".into()).spawn(move || animator(app));
    }
}

fn animator(app: AppHandle) {
    let mut last = Instant::now();
    let mut next = last;
    loop {
        {
            let st = app.state::<AppState>();
            let mut g = st.motion.lock();
            if matches!(*g, Motion::Idle) {
                while matches!(*g, Motion::Idle) {
                    st.motion_cv.wait(&mut g);
                }
                last = Instant::now();
                next = last;
            }
        }
        next += FRAME;
        let now = Instant::now();
        if next > now {
            std::thread::sleep(next - now);
        } else {
            next = now;
        }
        let now = Instant::now();
        let dt = (now - last).as_secs_f64().clamp(0.001, 0.1);
        last = now;
        frame(&app, dt);
    }
}

fn frame(app: &AppHandle, dt: f64) {
    let Some(w) = overlay(app) else {
        *app.state::<AppState>().motion.lock() = Motion::Idle;
        return;
    };
    let Some(cur) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    let dragging = matches!(*app.state::<AppState>().motion.lock(), Motion::Drag { .. });
    let cursor = if dragging { app.cursor_position().ok().map(|c| (c.x, c.y)) } else { None };
    let work = cursor.and_then(|(x, y)| monitor_at(app, x, y)).map(|m| work_rect(&m));
    let input = FrameIn { dt, cur, sf, cursor, work, stage: (STAGE_W, STAGE_H) };
    // the lock is never held across window calls (they may need the main thread)
    let out = motion::step(&mut app.state::<AppState>().motion.lock(), input);
    if let Some(r) = out.rect {
        if r != cur {
            place(app, &w, r, (r.w, r.h) != (cur.w, cur.h));
        }
    }
    let ppl = (cur.w as f64 / STAGE_W).max(0.1); // physical px per logical stage px
    if let Some((vx, vy)) = out.vel {
        let moving = out.landed.is_none();
        let mut ev = json!({ "vx": vx / ppl, "vy": vy / ppl, "moving": moving });
        if let Some(pull) = out.pull {
            ev["pull"] = json!(pull);
        }
        if let Some(impact) = out.landed {
            ev["land"] = json!(impact);
        }
        emit_overlay(app, "critter:motion", ev);
    }
    if out.landed.is_some() {
        persist_after_settle(app);
    }
    match out.arrived {
        Some(After::Persist) => persist_after_settle(app),
        Some(After::TakeoverArrived) => emit_overlay(app, "critter:takeover", "arrived"),
        Some(After::TakeoverHome) => {
            *app.state::<AppState>().takeover.lock() = None;
            emit_overlay(app, "critter:takeover", "home");
        }
        Some(After::Nothing) | None => {}
    }
}

/// The async placement lands a moment later; persist once the window is really there.
fn persist_after_settle(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_millis(60));
        persist_position(&app);
    });
}

/// Eased travel from the window's current pose to `to` (instant when reduced motion is on).
fn travel(app: &AppHandle, to: Pose, then: After) {
    travel_ms(app, to, then, None);
}

/// `ms`: fixed duration (a steady walk), or None for the distance-based default.
fn travel_ms(app: &AppHandle, to: Pose, then: After, ms: Option<u64>) {
    let Some(w) = overlay(app) else { return };
    let Some(cur) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    let from = Pose::of(cur, cur_scale(cur, sf));
    if reduced_motion(app) {
        let r = to.rect((STAGE_W, STAGE_H), sf);
        place(app, &w, r, (r.w, r.h) != (cur.w, cur.h));
        set_motion(app, Motion::Tween { from: to, to, elapsed: 0.0, ms: 1, then });
        return;
    }
    let dist = (to.ax - from.ax).hypot(to.ay - from.ay) / sf + (to.scale - from.scale).abs() as f64 * 40.0;
    let ms = ms.unwrap_or_else(|| motion::tween_ms(dist));
    set_motion(app, Motion::Tween { from, to, elapsed: 0.0, ms, then });
}

/// Scale change: eased through whole scales, bottom-centre anchored (clamped into the work area).
pub fn apply_scale(app: &AppHandle, scale: i64) {
    if let Some(t) = app.state::<AppState>().takeover.lock().as_mut() {
        t.home.scale = scale; // applied on the way home
        return;
    }
    let Some(w) = overlay(app) else { return };
    let Some(old) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    let mut next = Pose { scale, ..Pose::of(old, cur_scale(old, sf)) }.rect((STAGE_W, STAGE_H), sf);
    if !locked(app) {
        if let Some(m) = monitor_at(app, (old.x + old.w / 2) as f64, (old.y + old.h / 2) as f64) {
            next = clamp_rect(next, work_rect(&m));
        }
    }
    travel(app, Pose::of(next, scale), After::Persist);
}

/* ---- display changes ---- */

/// Re-fit the overlay after a monitor was removed / moved / changed DPI: the window is clamped into
/// the work area of the monitor under its centre (or the primary monitor when that one is gone), and
/// resized for the new scale factor. Skipped while peeking, moving or during the stretch takeover.
pub fn reclamp_overlay(app: &AppHandle) {
    if locked(app) || !motion_idle(app) || app.state::<AppState>().takeover.lock().is_some() {
        return;
    }
    let Some(w) = overlay(app) else { return };
    let Some(r) = win_rect(&w) else { return };
    let Some(m) = monitor_at(app, (r.x + r.w / 2) as f64, (r.y + r.h / 2) as f64) else { return };
    let (lw, lh) = overlay_logical(store::scale(app));
    let (nw, nh) = physical((lw, lh), m.scale_factor());
    let target = clamp_rect(Rect { x: r.x, y: r.y, w: nw, h: nh }, work_rect(&m));
    if target != r {
        place(app, &w, target, (nw, nh) != (r.w, r.h));
        persist_after_settle(app);
    }
}

/// Cheap fingerprint of the monitor layout (position, size, scale of every monitor).
fn monitor_signature(app: &AppHandle) -> Vec<(i32, i32, u32, u32, i64)> {
    let mut v: Vec<_> = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .map(|m| {
            let (p, s) = (m.position(), m.size());
            (p.x, p.y, s.width, s.height, (m.scale_factor() * 100.0).round() as i64)
        })
        .collect();
    v.sort_unstable();
    v
}

/// Tauri has no display-removed event, so a 3 s watcher compares the monitor fingerprint and
/// re-clamps the overlay when it changes (also reacts to taskbar / work-area changes via the
/// overlay's own moved/scale events registered in `lib.rs`).
pub fn watch_displays(app: AppHandle) {
    std::thread::Builder::new()
        .name("display-watch".into())
        .spawn(move || {
            let mut last = monitor_signature(&app);
            loop {
                std::thread::sleep(std::time::Duration::from_secs(3));
                let now = monitor_signature(&app);
                if now != last && !now.is_empty() {
                    last = now;
                    reclamp_overlay(&app);
                }
            }
        })
        .ok();
}

/* ---- commands: click-through + drag ---- */

/// Click-through off (`on`) only over the critter. Idempotent: the renderer re-asserts its hover
/// state now and then, and only a real change touches the window style.
pub fn set_interactive(app: &AppHandle, on: bool) {
    let st = app.state::<AppState>();
    if let Some(w) = overlay(app) {
        if crate::state::is_hidden(app) {
            return; // not realized yet (Linux/tao would panic); re-applied on show
        }
        if st.interactive.swap(on, Ordering::AcqRel) != on {
            let _ = w.set_ignore_cursor_events(!on);
        }
        if on {
            // another topmost window (the taskbar after a click, a tool palette) may have been raised over
            // the critter: hovering it must bring it back on top, or the click lands on that window
            raise_topmost(&w);
        }
    }
}

/// Make the window click-through again and forget the interactive state (show, create).
fn reset_click_through(app: &AppHandle, w: &WebviewWindow) {
    app.state::<AppState>().interactive.store(false, Ordering::Release);
    let _ = w.set_ignore_cursor_events(true);
}

/// Pick-up: the window follows the cursor on a critically damped spring until `drag_end`.
pub fn drag_start(app: &AppHandle) {
    // peeking: the head must not be dragged off its edge; a Focus Guard visit (also peek_locked) may be
    if crate::state::is_peeking(app) || takeover_active(app) {
        return;
    }
    let Some(w) = overlay(app) else { return };
    let (Ok(c), Some(r)) = (app.cursor_position(), win_rect(&w)) else { return };
    let (x, y) = match *app.state::<AppState>().motion.lock() {
        Motion::Drag { x, y, .. } | Motion::Settle { x, y, .. } => (x, y), // re-grab mid-settle: no jump
        _ => (Crit::at(r.x as f64), Crit::at(r.y as f64)),
    };
    let grip = motion::Grip::new(c.y, r, STAGE_W);
    set_motion(app, Motion::Drag { grab: (c.x, c.y), origin: (x.x, y.x), grip, x, y });
}

/// Kept for the IPC contract: the animator samples the global cursor itself at display rate.
pub fn drag_move(_app: &AppHandle) {}

/// Release: ease into the resting place (clamped, snapped onto the floor when close), then land.
pub fn drag_end(app: &AppHandle) {
    let Some(w) = overlay(app) else { return };
    let Some(r) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    let cursor = app.cursor_position().ok().map(|c| (c.x, c.y));
    let work = cursor.and_then(|(x, y)| monitor_at(app, x, y)).map(|m| work_rect(&m));
    let st = app.state::<AppState>();
    let next = motion::release(&st.motion.lock(), cursor, (r.w, r.h), work, (FLOOR_SNAP * sf).round() as i32, sf);
    if matches!(next, Motion::Settle { .. }) {
        set_motion(app, next);
    }
}

/* ---- visibility ---- */

pub fn set_companion_visible(app: &AppHandle, visible: bool) {
    if !visible {
        takeover_abort(app);
    }
    app.state::<AppState>().hidden.store(!visible, Ordering::Relaxed);
    if let Some(w) = overlay(app) {
        let _ = if visible { w.show() } else { w.hide() };
        if visible {
            reset_click_through(app, &w);
        }
    }
    crate::tray::refresh(app);
}

pub fn toggle_companion_visible(app: &AppHandle) {
    set_companion_visible(app, crate::state::is_hidden(app));
}

/* ---- peek (peek.rs drives these) ---- */

/// Slide the overlay (possibly partly off-screen) without clamping or persisting. `None` ends the
/// peek and eases back to the pre-peek position clamped to its monitor.
pub fn set_peek_position(app: &AppHandle, pos: Option<(i32, i32)>) {
    let Some(w) = overlay(app) else { return };
    let Some(cur) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    let scale = cur_scale(cur, sf);
    let st = app.state::<AppState>();
    match pos {
        Some((x, y)) => {
            if crate::state::is_peeking(app) {
                takeover_abort(app); // peek wins over the takeover (a Focus Guard visit never starts during one)
            }
            if !st.peek_locked.swap(true, Ordering::Relaxed) {
                *st.peek_restore.lock() = Some((cur.x, cur.y));
            }
            travel(app, Pose::of(Rect { x, y, ..cur }, scale), After::Nothing);
        }
        None => {
            st.peek_locked.store(false, Ordering::Relaxed);
            let restore = st.peek_restore.lock().take();
            if let Some((x, y)) = restore {
                let mut t = Rect { x, y, ..cur };
                if let Some(m) = monitor_at(app, x as f64, y as f64) {
                    t = clamp_rect(t, work_rect(&m));
                }
                travel(app, Pose::of(t, scale), After::Nothing);
            }
        }
    }
}

/* ---- stretch takeover: travel to the screen centre, grow, and back ---- */

#[derive(Clone, Copy, Debug)]
pub struct Takeover {
    /// where (and how big) the critter was before it came over
    pub home: Pose,
}

/// Begin the takeover (caller checked DND / fullscreen). Returns false when it cannot run now:
/// reduced motion, peeking, hidden, already running, or the window is being dragged.
pub fn takeover_start(app: &AppHandle) -> bool {
    let st = app.state::<AppState>();
    // a Focus Guard visit (peek_locked without peeking) does not block it: the takeover wins, the visit waits
    if reduced_motion(app)
        || crate::state::is_peeking(app)
        || crate::state::is_hidden(app)
        || user_moving(app)
        || st.takeover.lock().is_some()
    {
        return false;
    }
    let Some(w) = overlay(app) else { return false };
    let Some(cur) = win_rect(&w) else { return false };
    let sf = w.scale_factor().unwrap_or(1.0);
    let Some(m) = monitor_at(app, (cur.x + cur.w / 2) as f64, (cur.y + cur.h / 2) as f64) else { return false };
    let work = work_rect(&m);
    let scale = cur_scale(cur, sf);
    let big = motion::takeover_scale(work.h as f64 / sf, STAGE_H, scale);
    let h = STAGE_H * big as f64 * sf;
    let ay = (work.y as f64 + work.h as f64 / 2.0 + h / 2.0).min((work.y + work.h) as f64);
    let to = Pose { ax: work.x as f64 + work.w as f64 / 2.0, ay, scale: big };
    // home = the real spot, also when a Focus Guard visit had taken the critter to a window edge
    let home_rect = match *st.peek_restore.lock() {
        Some((x, y)) if locked(app) => Rect { x, y, ..cur },
        _ => cur,
    };
    *st.takeover.lock() = Some(Takeover { home: Pose::of(home_rect, scale) });
    emit_overlay(app, "critter:takeover", "travel");
    let dist = (to.ax - cur.x as f64).hypot(to.ay - cur.y as f64) / sf;
    let ms = (motion::tween_ms(dist) + 250).min(1150);
    let from = Pose::of(cur, scale);
    set_motion(app, Motion::Tween { from, to, elapsed: 0.0, ms, then: After::TakeoverArrived });
    // safety net: if the overlay never asks to go home (crash, reload), go home anyway
    let app2 = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(40));
        takeover_end(&app2);
    });
    true
}

/// Routine over: shrink and travel back to the spot it came from.
pub fn takeover_end(app: &AppHandle) {
    let home = app.state::<AppState>().takeover.lock().map(|t| t.home);
    let Some(home) = home else { return };
    if let Motion::Tween { then: After::TakeoverHome, .. } = *app.state::<AppState>().motion.lock() {
        return; // already on the way
    }
    emit_overlay(app, "critter:takeover", "return");
    travel(app, home, After::TakeoverHome);
}

/// Peek / hide interrupt the takeover: jump home at once (no travel), tell the overlay.
fn takeover_abort(app: &AppHandle) {
    let home = app.state::<AppState>().takeover.lock().take().map(|t| t.home);
    let Some(home) = home else { return };
    *app.state::<AppState>().motion.lock() = Motion::Idle;
    if let Some(w) = overlay(app) {
        let sf = w.scale_factor().unwrap_or(1.0);
        let r = home.rect((STAGE_W, STAGE_H), sf);
        place(app, &w, r, true);
    }
    emit_overlay(app, "critter:takeover", "home");
}

/* ---- settings window ---- */

/// Created lazily, destroyed on close (releases its webview memory while idling in the tray).
pub fn open_settings(app: &AppHandle) {
    if let Some(w) = app.get_webview_window(SETTINGS) {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
        return;
    }
    let b = WebviewWindowBuilder::new(app, SETTINGS, WebviewUrl::App("settings/index.html".into()))
        .title("CodeCritter Settings")
        .inner_size(900.0, 640.0)
        .min_inner_size(640.0, 480.0)
        .center()
        .visible(true);
    #[cfg(windows)]
    let b = {
        let b = b.additional_browser_args(&webview2_args());
        match webview_data_dir(app) {
            Some(d) => b.data_directory(d),
            None => b,
        }
    };
    let built = b.build();
    match built {
        Ok(w) => {
            #[cfg(target_os = "linux")]
            crate::platform::linux::tune_webview(&w);
            let _ = w.set_focus();
        }
        Err(e) => eprintln!("[windows] settings window: {e}"),
    }
}

/* ---- Focus Guard (focus/travel.rs drives the trip through these; peek_locked keeps it unpersisted) ---- */

/// The stretch takeover owns the window right now (Focus Guard travel waits).
pub fn takeover_active(app: &AppHandle) -> bool {
    app.state::<AppState>().takeover.lock().is_some()
}

/// The user is dragging the critter (or it is still settling after a drop).
pub fn user_moving(app: &AppHandle) -> bool {
    matches!(*app.state::<AppState>().motion.lock(), Motion::Drag { .. } | Motion::Settle { .. })
}

/// No window motion is running (a visit leg has arrived).
pub fn motion_is_idle(app: &AppHandle) -> bool {
    motion_idle(app)
}

/// Eased walk of the overlay (same size) to top-left pos, through the shared animator.
pub fn visit_to(app: &AppHandle, pos: (i32, i32)) {
    let Some(w) = overlay(app) else { return };
    let Some(cur) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    travel(app, Pose::of(Rect { x: pos.0, y: pos.1, ..cur }, cur_scale(cur, sf)), After::Nothing);
}

/// A patrol leg along the visited window's top edge: same size, fixed duration (a steady walking pace).
pub fn visit_walk(app: &AppHandle, pos: (i32, i32), ms: u64) {
    let Some(w) = overlay(app) else { return };
    let Some(cur) = win_rect(&w) else { return };
    let sf = w.scale_factor().unwrap_or(1.0);
    travel_ms(app, Pose::of(Rect { x: pos.0, y: pos.1, ..cur }, cur_scale(cur, sf)), After::Nothing, Some(ms));
}

/// The user dragged the critter off the window edge it was visiting: forget the "home" it would have
/// walked back to and keep the overlay where it was dropped (then persist that as its new position).
pub fn release_travel_here(app: &AppHandle) {
    let st = app.state::<AppState>();
    st.peek_restore.lock().take();
    st.peek_locked.store(false, Ordering::Relaxed);
    persist_position(app);
}

#[cfg(test)]
mod tests {
    use super::*;

    const WORK: Rect = Rect { x: 0, y: 0, w: 1920, h: 1040 };

    #[test]
    #[cfg(windows)]
    fn webview_args_allow_autoplay_and_combine_dev_extras() {
        // the click-through overlay never gets a user gesture: without this flag its AudioContext stays suspended
        assert!(WEBVIEW2_ARGS.contains("--autoplay-policy=no-user-gesture-required"));
        assert!(WEBVIEW2_ARGS.contains("--disable-features="));
        let both = combine_args(WEBVIEW2_ARGS, Some(" --remote-debugging-port=9333 "));
        assert!(both.starts_with(WEBVIEW2_ARGS) && both.ends_with("--remote-debugging-port=9333"));
        assert_eq!(combine_args(WEBVIEW2_ARGS, Some("")), WEBVIEW2_ARGS);
        assert_eq!(combine_args(WEBVIEW2_ARGS, None), WEBVIEW2_ARGS);
    }

    #[test]
    fn clamp_inside() {
        let r = clamp_rect(Rect { x: -50, y: 2000, w: 256, h: 224 }, WORK);
        assert_eq!((r.x, r.y), (0, 1040 - 224));
        let r = clamp_rect(Rect { x: 1900, y: 5, w: 256, h: 224 }, WORK);
        assert_eq!((r.x, r.y), (1920 - 256, 5));
    }

    #[test]
    fn default_spot_windows_and_other() {
        let r = default_rect_for(WORK, (256, 224), default_margin(true));
        assert_eq!((r.x, r.y), (1920 - 256 - 260, 1040 - 224));
        let r = default_rect_for(WORK, (256, 224), default_margin(false));
        assert_eq!(r.x, 1920 - 256 - 24);
    }

    #[test]
    fn logical_size_follows_scale() {
        assert_eq!(overlay_logical(1), (128.0, 112.0));
        assert_eq!(overlay_logical(4), (512.0, 448.0));
    }
}
