//! The critter's trip to the top edge of the distracting window and back.
//!
//! The overlay is moved with `winmgr::set_peek_position` (the same "go somewhere temporarily, never persist,
//! restore home afterwards" mechanism peek mode uses), so a visit never overwrites the saved position.
//! Pure geometry + easing live at the top (unit-tested); the thread below only steps them at ~30 fps and
//! only while a visit is active (it blocks on a channel otherwise: no idle wake-ups).

use super::sys;
use crate::{state, winmgr};
use serde_json::json;
use std::{
    sync::{
        mpsc::{channel, RecvTimeoutError, Sender},
        OnceLock,
    },
    time::{Duration, Instant},
};
use tauri::{AppHandle, Manager};

/// (left, top, right, bottom), physical px.
pub type Rect = (i32, i32, i32, i32);

/// Stage geometry the overlay window is drawn with (src/renderer/overlay/engine/types.ts): the feet sit at
/// stage y 110 of 112; a small critter's head plus a two line bubble or the button panel need about 56
/// stage px above the feet.
const STAGE_H: f64 = 112.0;
const FEET_Y: f64 = 110.0;
const HEADROOM: f64 = 56.0;

pub fn ease_in_out(u: f64) -> f64 {
    let u = u.clamp(0.0, 1.0);
    if u < 0.5 {
        4.0 * u * u * u
    } else {
        1.0 - (-2.0 * u + 2.0).powi(3) / 2.0
    }
}

/// Top-left of the overlay so the critter stands on the top edge of `win` (near the tab strip / title bar),
/// clear of the caption buttons, never off its monitor. `size` is the overlay's outer size, `sf` the DPI
/// scale factor. A maximised window has no room above its edge: the critter then stands lower, so its head
/// and bubble still fit on screen.
pub fn target_position(win: Rect, size: (i32, i32), mon: Rect, sf: f64) -> (i32, i32) {
    let k = size.1 as f64 / STAGE_H;
    let feet_off = FEET_Y * k;
    let want_feet = win.1 as f64 + 6.0 * sf;
    let min_feet = mon.1 as f64 + HEADROOM * k + 4.0 * sf;
    let feet = want_feet.max(min_feet);
    let width = (win.2 - win.0) as f64;
    let cx = (win.0 as f64 + width * 0.55).min(win.2 as f64 - 170.0 * sf).max(win.0 as f64 + 40.0 * sf);
    let x = (cx - size.0 as f64 / 2.0).round() as i32;
    let y = (feet - feet_off).round() as i32;
    let max_x = (mon.2 - size.0).max(mon.0);
    (x.clamp(mon.0, max_x), y.min((mon.3 - size.1).max(mon.1)))
}

/// Seconds a trip of `dist` px takes (fast enough to feel purposeful, slow enough to follow).
pub fn trip_secs(dist: f64) -> f64 {
    (dist / 1100.0).clamp(0.8, 1.8)
}

fn lerp(a: (f64, f64), b: (f64, f64), u: f64) -> (f64, f64) {
    (a.0 + (b.0 - a.0) * u, a.1 + (b.1 - a.1) * u)
}

#[derive(Debug)]
pub enum Cmd {
    /// Start / re-aim a visit at a window id.
    Go(u64),
    /// The visit is over: walk home, then restore the overlay.
    Return,
    /// Stop moving and leave the overlay where it is (peek mode took over).
    Abort,
}

static TX: OnceLock<Sender<Cmd>> = OnceLock::new();

pub fn send(cmd: Cmd) {
    if let Some(tx) = TX.get() {
        let _ = tx.send(cmd);
    }
}

struct Anim {
    from: (f64, f64),
    to: (f64, f64),
    t0: Instant,
    dur: f64,
}

impl Anim {
    fn new(from: (f64, f64), to: (f64, f64)) -> Anim {
        let d = ((to.0 - from.0).powi(2) + (to.1 - from.1).powi(2)).sqrt();
        Anim { from, to, t0: Instant::now(), dur: trip_secs(d) }
    }
    fn at(&self) -> ((f64, f64), bool) {
        let u = self.t0.elapsed().as_secs_f64() / self.dur;
        (lerp(self.from, self.to, ease_in_out(u)), u >= 1.0)
    }
}

enum Phase {
    Going(Anim),
    /// Sitting on the edge; follows the window if it moves.
    Hover,
    Home(Anim),
}

struct Trip {
    window: u64,
    phase: Phase,
    pos: (f64, f64),
    /// Where we last put the overlay (to notice the user dragging it).
    last_set: (i32, i32),
    arrived: bool,
}

fn overlay_pos(app: &AppHandle) -> Option<(i32, i32)> {
    let p = winmgr::overlay(app)?.outer_position().ok()?;
    Some((p.x, p.y))
}

/// Where the critter should stand for `window` right now.
fn aim(app: &AppHandle, window: u64) -> Option<(i32, i32)> {
    let w = winmgr::overlay(app)?;
    let size = w.outer_size().ok()?;
    let rect = sys::window_rect(window)?;
    let (cx, cy) = ((rect.0 + rect.2) as f64 / 2.0, (rect.1 + rect.3) as f64 / 2.0);
    let m = app.monitor_from_point(cx, cy).ok().flatten().or_else(|| app.primary_monitor().ok().flatten())?;
    let (mp, ms) = (m.position(), m.size());
    let mon = (mp.x, mp.y, mp.x + ms.width as i32, mp.y + ms.height as i32);
    Some(target_position(rect, (size.width as i32, size.height as i32), mon, m.scale_factor()))
}

fn put(app: &AppHandle, trip: &mut Trip, pos: (f64, f64)) {
    trip.pos = pos;
    let p = (pos.0.round() as i32, pos.1.round() as i32);
    trip.last_set = p;
    winmgr::set_peek_position(app, Some(p));
}

fn emit(app: &AppHandle, ev: serde_json::Value) {
    winmgr::emit_overlay(app, "critter:focus", ev);
}

/// Tell the monitor loop the user dragged the critter off its perch.
fn dismissed(app: &AppHandle) {
    winmgr::release_travel_here(app);
    super::on_dragged(app);
}

fn step(app: &AppHandle, trip: &mut Trip) -> bool /* keep going */ {
    if state::is_peeking(app) {
        return false; // peek mode owns the overlay now
    }
    // the user grabbed the critter and moved it: that is "leave me alone", not a click
    if app.state::<state::AppState>().drag.lock().is_some() {
        if let Some(now) = overlay_pos(app) {
            if (now.0 - trip.last_set.0).abs() > 10 || (now.1 - trip.last_set.1).abs() > 10 {
                dismissed(app);
                return false;
            }
        }
        return true;
    }
    match &trip.phase {
        Phase::Going(a) => {
            let Some(target) = aim(app, trip.window) else {
                return go_home(app, trip);
            };
            // aim at where the window is NOW, so a window that moves while we walk is still reached
            let u = a.t0.elapsed().as_secs_f64() / a.dur;
            let to = (target.0 as f64, target.1 as f64);
            let p = lerp(a.from, to, ease_in_out(u));
            put(app, trip, p);
            if u >= 1.0 {
                trip.phase = Phase::Hover;
                if !trip.arrived {
                    trip.arrived = true;
                    emit(app, json!({ "kind": "arrived" }));
                }
            }
            true
        }
        Phase::Hover => {
            let Some(target) = aim(app, trip.window) else {
                return go_home(app, trip);
            };
            let to = (target.0 as f64, target.1 as f64);
            let d = ((to.0 - trip.pos.0).powi(2) + (to.1 - trip.pos.1).powi(2)).sqrt();
            if d > 1.0 {
                let next = if d < 2.0 { to } else { lerp(trip.pos, to, 0.35) };
                put(app, trip, next);
            }
            true
        }
        Phase::Home(a) => {
            let (p, done) = a.at();
            if done {
                winmgr::set_peek_position(app, None);
                emit(app, json!({ "kind": "home" }));
                return false;
            }
            put(app, trip, p);
            true
        }
    }
}

/// Start the walk back to the pre-visit spot (or finish at once when already there).
fn go_home(app: &AppHandle, trip: &mut Trip) -> bool {
    let home = *app.state::<state::AppState>().peek_restore.lock();
    match home {
        Some((x, y)) => {
            trip.phase = Phase::Home(Anim::new(trip.pos, (x as f64, y as f64)));
            true
        }
        None => {
            winmgr::set_peek_position(app, None);
            emit(app, json!({ "kind": "home" }));
            false
        }
    }
}

pub fn start(app: AppHandle) {
    let (tx, rx) = channel::<Cmd>();
    let _ = TX.set(tx);
    std::thread::Builder::new()
        .name("focus-travel".into())
        .spawn(move || {
            let mut trip: Option<Trip> = None;
            loop {
                let cmd = if trip.is_some() {
                    match rx.recv_timeout(Duration::from_millis(33)) {
                        Ok(c) => Some(c),
                        Err(RecvTimeoutError::Timeout) => None,
                        Err(RecvTimeoutError::Disconnected) => break,
                    }
                } else {
                    match rx.recv() {
                        Ok(c) => Some(c),
                        Err(_) => break,
                    }
                };
                match cmd {
                    Some(Cmd::Go(window)) => {
                        // never while peeking (a fullscreen app is in front) or while dragging
                        if state::is_peeking(&app) {
                            continue;
                        }
                        match trip.as_mut() {
                            Some(t) => {
                                t.window = window;
                                let to = aim(&app, window).map(|p| (p.0 as f64, p.1 as f64)).unwrap_or(t.pos);
                                t.phase = Phase::Going(Anim::new(t.pos, to));
                                t.arrived = false;
                            }
                            None => {
                                let Some(cur) = overlay_pos(&app) else { continue };
                                let from = (cur.0 as f64, cur.1 as f64);
                                // first call records the pre-visit position as "home" and locks persistence
                                winmgr::set_peek_position(&app, Some(cur));
                                let to = aim(&app, window).map(|p| (p.0 as f64, p.1 as f64)).unwrap_or(from);
                                trip = Some(Trip {
                                    window,
                                    phase: Phase::Going(Anim::new(from, to)),
                                    pos: from,
                                    last_set: cur,
                                    arrived: false,
                                });
                            }
                        }
                    }
                    Some(Cmd::Return) => {
                        if let Some(t) = trip.as_mut() {
                            if !matches!(t.phase, Phase::Home(_)) && !go_home(&app, t) {
                                trip = None;
                            }
                        } else if app.state::<state::AppState>().peek_locked.load(std::sync::atomic::Ordering::Relaxed)
                            && !state::is_peeking(&app)
                        {
                            winmgr::set_peek_position(&app, None);
                            emit(&app, json!({ "kind": "home" }));
                        } else {
                            emit(&app, json!({ "kind": "home" }));
                        }
                    }
                    Some(Cmd::Abort) => {
                        trip = None;
                        emit(&app, json!({ "kind": "home" }));
                    }
                    None => {}
                }
                if let Some(t) = trip.as_mut() {
                    if !step(&app, t) {
                        trip = None;
                    }
                }
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    const MON: Rect = (0, 0, 1920, 1080);
    const SIZE: (i32, i32) = (256, 224); // scale 2 at 100% DPI

    #[test]
    fn easing_is_monotonic_and_pinned() {
        assert_eq!(ease_in_out(0.0), 0.0);
        assert_eq!(ease_in_out(1.0), 1.0);
        assert!((ease_in_out(0.5) - 0.5).abs() < 1e-9);
        let mut prev = 0.0;
        for i in 0..=100 {
            let v = ease_in_out(i as f64 / 100.0);
            assert!(v >= prev);
            prev = v;
        }
        assert_eq!(ease_in_out(-3.0), 0.0);
        assert_eq!(ease_in_out(9.0), 1.0);
    }

    #[test]
    fn trip_time_is_clamped() {
        assert_eq!(trip_secs(10.0), 0.8);
        assert_eq!(trip_secs(100_000.0), 1.8);
        assert!(trip_secs(1100.0) > 0.99 && trip_secs(1100.0) < 1.01);
    }

    #[test]
    fn stands_on_the_top_edge_of_a_floating_window() {
        let win = (300, 400, 1300, 900);
        let (x, y) = target_position(win, SIZE, MON, 1.0);
        // feet (stage y 110 of 112 -> 220 px down the overlay) land 6 px inside the window's top edge
        assert_eq!(y + 220, 406);
        // 55% along the window, centred on the critter
        assert_eq!(x + 128, 300 + 550);
    }

    #[test]
    fn maximised_window_keeps_head_and_bubble_on_screen() {
        let win = (0, 0, 1920, 1080);
        let (_, y) = target_position(win, SIZE, MON, 1.0);
        // bubble top (56 stage px above the feet, 112 px) must not be above the monitor
        let feet = y + 220;
        assert!(feet - 112 >= 0, "feet {feet}");
        assert!(feet < 200, "still near the top: {feet}");
    }

    #[test]
    fn stays_clear_of_the_caption_buttons_and_inside_the_monitor() {
        let win = (100, 300, 700, 800);
        let (x, _) = target_position(win, SIZE, MON, 1.0);
        assert!(x + 128 <= 700 - 170, "centre {} stays 170 px from the right edge", x + 128);
        // narrow window at the screen edge
        let (x, _) = target_position((1800, 300, 1920, 600), SIZE, MON, 1.0);
        assert!(x >= 0 && x + SIZE.0 <= 1920);
        // second monitor to the left
        let mon2 = (-1920, 0, 0, 1080);
        let (x, _) = target_position((-1800, 300, -800, 800), SIZE, mon2, 1.0);
        assert!(x >= -1920 && x + SIZE.0 <= 0);
    }

    #[test]
    fn hidpi_scales_the_offsets() {
        let (_, y1) = target_position((300, 400, 1300, 900), SIZE, MON, 1.0);
        let (_, y2) = target_position((300, 400, 1300, 900), (512, 448), MON, 2.0);
        assert_eq!(y1 + 220, 406);
        assert_eq!(y2 + 440, 412);
    }

    #[test]
    fn never_below_the_monitor() {
        let (_, y) = target_position((300, 1070, 1300, 1400), SIZE, MON, 1.0);
        assert!(y + SIZE.1 <= 1080);
    }
}
