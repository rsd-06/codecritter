//! The critter's trip to the top edge of the distracting window, its patrol back and forth along that edge
//! (until the visit ends), and the walk back.
//!
//! The trip is locked like peek (`winmgr::set_peek_position`: "go somewhere temporarily, never persist,
//! restore home afterwards"), so a visit never overwrites the saved position. The legs are eased tweens of the
//! shared window animator (`winmgr::visit_to`, the same curve as every other window move); the stretch takeover
//! wins over a visit (the walk waits and resumes). Pure geometry lives at the top (unit-tested); the thread below
//! only checks progress at ~30 fps while a visit is active (it blocks on a channel otherwise: no idle wake-ups).

use super::sys;
use crate::{state, winmgr};
use serde_json::json;
use std::{
    sync::{
        mpsc::{channel, RecvTimeoutError, Sender},
        OnceLock,
    },
    time::Duration,
};
use tauri::{AppHandle, Manager};

/// (left, top, right, bottom), physical px.
pub type Rect = (i32, i32, i32, i32);

/// Stage geometry the overlay window is drawn with (src/renderer/overlay/engine/types.ts): the feet sit at
/// stage y 110 of 112; the full-size critter's head plus the icon buttons above it need about 82 stage px
/// above the feet.
const STAGE_H: f64 = 112.0;
const FEET_Y: f64 = 110.0;
const HEADROOM: f64 = 82.0;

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

/// Left and right ends of the patrol along `win`'s top edge (overlay top-left x), plus the overlay y. The
/// right end stays clear of the caption buttons; a window too narrow to walk on gives one spot.
pub fn patrol_span(win: Rect, size: (i32, i32), mon: Rect, sf: f64) -> (i32, i32, i32) {
    let (mid_x, y) = target_position(win, size, mon, sf);
    let half = size.0 as f64 / 2.0;
    let cx_min = win.0 as f64 + 70.0 * sf;
    let cx_max = win.2 as f64 - 170.0 * sf;
    if cx_max - cx_min < 40.0 * sf {
        return (mid_x, mid_x, y);
    }
    let max_x = (mon.2 - size.0).max(mon.0);
    let lx = ((cx_min - half).round() as i32).clamp(mon.0, max_x);
    let rx = ((cx_max - half).round() as i32).clamp(mon.0, max_x);
    (lx.min(rx), rx.max(lx), y)
}

/// Walking pace on the window edge, logical px per second.
const PATROL_SPEED: f64 = 60.0;
/// Pause at each end of the edge before turning round.
const PATROL_REST: Duration = Duration::from_millis(1400);

/// Duration of a patrol leg of `dx` physical px.
pub fn leg_ms(dx: i32, sf: f64) -> u64 {
    ((dx.abs() as f64 / sf.max(0.5)) / PATROL_SPEED * 1000.0).round().max(400.0) as u64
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

enum Phase {
    /// Walking to the window edge (an eased tween in the shared window animator).
    Going,
    /// Walking back and forth along the edge (`dir` -1 left / 1 right); follows the window if it moves.
    /// `rest_until`: standing at an end until then.
    Patrol { dir: i8, rest_until: Option<std::time::Instant> },
    /// Walking back home (eased by `winmgr::set_peek_position(None)`); done when the animator is idle.
    Home,
}

struct Trip {
    window: u64,
    phase: Phase,
    /// Where the current leg is heading / where the critter sits (to notice the user dragging it).
    goal: (i32, i32),
    arrived: bool,
    /// The stretch takeover borrowed the window: resume the walk once it is home again.
    paused: bool,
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

/// The patrol ends for `window` right now.
fn span(app: &AppHandle, window: u64) -> Option<(i32, i32, i32, f64)> {
    let w = winmgr::overlay(app)?;
    let size = w.outer_size().ok()?;
    let rect = sys::window_rect(window)?;
    let (cx, cy) = ((rect.0 + rect.2) as f64 / 2.0, (rect.1 + rect.3) as f64 / 2.0);
    let m = app.monitor_from_point(cx, cy).ok().flatten().or_else(|| app.primary_monitor().ok().flatten())?;
    let (mp, ms) = (m.position(), m.size());
    let mon = (mp.x, mp.y, mp.x + ms.width as i32, mp.y + ms.height as i32);
    let sf = m.scale_factor();
    let (l, r, y) = patrol_span(rect, (size.width as i32, size.height as i32), mon, sf);
    Some((l, r, y, sf))
}

/// Start a patrol leg towards the `dir` end of the edge.
fn patrol_leg(app: &AppHandle, trip: &mut Trip, dir: i8) -> bool {
    let Some((l, r, y, sf)) = span(app, trip.window) else { return false };
    let from = overlay_pos(app).unwrap_or(trip.goal);
    let to = (if dir < 0 { l } else { r }, y);
    trip.goal = to;
    trip.phase = Phase::Patrol { dir, rest_until: None };
    let ms = leg_ms(to.0 - from.0, sf);
    winmgr::visit_walk(app, to, ms);
    emit(app, json!({ "kind": "patrol", "dir": dir, "ms": ms }));
    true
}

fn dist(a: (i32, i32), b: (i32, i32)) -> f64 {
    ((a.0 - b.0) as f64).hypot((a.1 - b.1) as f64)
}

/// Start (or re-aim) the walk to the window edge through the shared eased animator.
fn walk_to(app: &AppHandle, trip: &mut Trip, to: (i32, i32)) {
    trip.goal = to;
    trip.phase = Phase::Going;
    winmgr::visit_to(app, to);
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
    // the stretch takeover wins: hold still until it has brought the critter home, then walk again
    if winmgr::takeover_active(app) {
        trip.paused = true;
        return true;
    }
    // the user grabbed the critter and moved it: that is "leave me alone", not a click
    if winmgr::user_moving(app) {
        if let Some(now) = overlay_pos(app) {
            if dist(now, trip.goal) > 10.0 {
                dismissed(app);
                return false;
            }
        }
        return true;
    }
    if trip.paused {
        trip.paused = false;
        if !matches!(trip.phase, Phase::Home) {
            match aim(app, trip.window) {
                Some(to) => walk_to(app, trip, to),
                None => return go_home(app, trip),
            }
            return true;
        }
    }
    match trip.phase {
        Phase::Going => {
            let Some(target) = aim(app, trip.window) else {
                return go_home(app, trip);
            };
            // the window moved while we walk: re-aim so it is still reached
            if dist(target, trip.goal) > 24.0 {
                walk_to(app, trip, target);
            } else if winmgr::motion_is_idle(app) {
                if !trip.arrived {
                    trip.arrived = true;
                    emit(app, json!({ "kind": "arrived" }));
                }
                // first leg: towards the farther end
                let dir = match span(app, trip.window) {
                    Some((l, r, _, _)) if (trip.goal.0 - l).abs() > (r - trip.goal.0).abs() => -1,
                    _ => 1,
                };
                if !patrol_leg(app, trip, dir) {
                    return go_home(app, trip);
                }
            }
            true
        }
        Phase::Patrol { dir, rest_until } => {
            let Some((l, r, y, _)) = span(app, trip.window) else {
                return go_home(app, trip);
            };
            let end = (if dir < 0 { l } else { r }, y);
            let moved = (end.1 - trip.goal.1).abs() > 4 || (end.0 - trip.goal.0).abs() > 4;
            let here = overlay_pos(app).unwrap_or(trip.goal);
            if moved {
                if (here.1 - y).abs() > 80 {
                    walk_to(app, trip, (here.0.clamp(l, r), y)); // the window jumped: walk there first
                } else {
                    patrol_leg(app, trip, dir); // the window is being moved: keep walking along its new edge
                }
            } else if winmgr::motion_is_idle(app) {
                let now = std::time::Instant::now();
                match rest_until {
                    None => trip.phase = Phase::Patrol { dir, rest_until: Some(now + PATROL_REST) },
                    Some(t) if now >= t => {
                        patrol_leg(app, trip, -dir);
                    }
                    Some(_) => {}
                }
            }
            true
        }
        Phase::Home => {
            if winmgr::motion_is_idle(app) {
                emit(app, json!({ "kind": "home" }));
                return false;
            }
            true
        }
    }
}

/// Start the walk back to the pre-visit spot (or finish at once when there is none).
fn go_home(app: &AppHandle, trip: &mut Trip) -> bool {
    let home = *app.state::<state::AppState>().peek_restore.lock();
    winmgr::set_peek_position(app, None); // eased back through the animator
    match home {
        Some(h) => {
            trip.goal = h;
            trip.phase = Phase::Home;
            true
        }
        None => {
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
                        // never while peeking (a fullscreen app is in front)
                        if state::is_peeking(&app) {
                            continue;
                        }
                        match trip.as_mut() {
                            Some(t) => {
                                t.window = window;
                                t.arrived = false;
                                if !winmgr::takeover_active(&app) {
                                    if let Some(to) = aim(&app, window) {
                                        walk_to(&app, t, to);
                                    }
                                } else {
                                    t.paused = true;
                                }
                            }
                            None => {
                                let Some(cur) = overlay_pos(&app) else { continue };
                                // first call records the pre-visit position as "home" and locks persistence
                                winmgr::set_peek_position(&app, Some(cur));
                                let mut t = Trip { window, phase: Phase::Going, goal: cur, arrived: false, paused: false };
                                if winmgr::takeover_active(&app) {
                                    t.paused = true; // the takeover wins; walk once it is over
                                } else if let Some(to) = aim(&app, window) {
                                    walk_to(&app, &mut t, to);
                                }
                                trip = Some(t);
                            }
                        }
                    }
                    Some(Cmd::Return) => {
                        if let Some(t) = trip.as_mut() {
                            if !matches!(t.phase, Phase::Home) && !go_home(&app, t) {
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
        // head and buttons (82 stage px above the feet, 164 px) must not be above the monitor
        let feet = y + 220;
        assert!(feet - 164 >= 0, "feet {feet}");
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
    fn patrol_runs_along_the_edge_clear_of_the_caption_buttons() {
        let win = (300, 400, 1300, 900);
        let (l, r, y) = patrol_span(win, SIZE, MON, 1.0);
        assert_eq!(y + 220, 406, "same height as the first stop");
        assert_eq!(l + 128, 370);
        assert_eq!(r + 128, 1300 - 170);
        assert!(l < r);
        // too narrow to walk: one spot
        let (l, r, _) = patrol_span((300, 400, 500, 900), SIZE, MON, 1.0);
        assert_eq!(l, r);
        // never off the monitor
        let (l, r, _) = patrol_span((-200, 400, 2400, 900), SIZE, MON, 1.0);
        assert!(l >= 0 && r + SIZE.0 <= 1920);
    }

    #[test]
    fn legs_walk_at_a_steady_pace() {
        assert_eq!(leg_ms(600, 1.0), 10_000);
        assert_eq!(leg_ms(-600, 1.0), 10_000);
        assert_eq!(leg_ms(1200, 2.0), 10_000, "same logical distance on a HiDPI screen");
        assert_eq!(leg_ms(0, 1.0), 400);
    }

    #[test]
    fn never_below_the_monitor() {
        let (_, y) = target_position((300, 1070, 1300, 1400), SIZE, MON, 1.0);
        assert!(y + SIZE.1 <= 1080);
    }
}
