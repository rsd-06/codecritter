//! Pure window-motion math (no Tauri): the easing curve, tween timing, the critically damped follow
//! spring and the settle/snap rule. `winmgr` drives these from its animator thread.
//!
//! One vocabulary for every window move so they all feel the same:
//! - travels (peek in/out, scale change, stretch takeover, settle) use `ease_in_out_cubic` over
//!   `tween_ms(distance)`;
//! - dragging uses a critically damped spring (no overshoot, slight lag) on the window position.
//!
//! A window pose is its bottom-centre anchor (physical px) plus the integer stage scale; the size is
//! derived from the scale, so a scale tween always passes through whole-number scales (crisp pixels).

/// Rect in physical px.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Rect {
    pub x: i32,
    pub y: i32,
    pub w: i32,
    pub h: i32,
}

/// Smooth start and stop. `t` is clamped to 0..=1.
pub fn ease_in_out_cubic(t: f64) -> f64 {
    let t = t.clamp(0.0, 1.0);
    if t < 0.5 {
        4.0 * t * t * t
    } else {
        1.0 - (-2.0 * t + 2.0).powi(3) / 2.0
    }
}

/// Duration (ms) of a travel over `dist` logical px: short hops stay snappy, long trips stay calm.
pub fn tween_ms(dist_logical: f64) -> u64 {
    (220.0 + dist_logical.abs() * 0.5).clamp(240.0, 900.0).round() as u64
}

/// Window pose: bottom-centre anchor (physical px) and integer stage scale.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Pose {
    pub ax: f64,
    pub ay: f64,
    pub scale: i64,
}

impl Pose {
    /// Pose of a window rect with a known stage scale.
    pub fn of(r: Rect, scale: i64) -> Pose {
        Pose { ax: r.x as f64 + r.w as f64 / 2.0, ay: (r.y + r.h) as f64, scale }
    }

    /// Window rect for this pose: size = stage * scale * monitor scale factor.
    pub fn rect(&self, stage: (f64, f64), sf: f64) -> Rect {
        let w = (stage.0 * self.scale as f64 * sf).round() as i32;
        let h = (stage.1 * self.scale as f64 * sf).round() as i32;
        Rect { x: (self.ax - w as f64 / 2.0).round() as i32, y: (self.ay - h as f64).round() as i32, w, h }
    }
}

/// Pose at eased progress `e` (0..=1) between two poses. The scale moves in whole steps.
pub fn lerp_pose(a: Pose, b: Pose, e: f64) -> Pose {
    let s = a.scale as f64 + (b.scale - a.scale) as f64 * e;
    Pose { ax: a.ax + (b.ax - a.ax) * e, ay: a.ay + (b.ay - a.ay) * e, scale: s.round() as i64 }
}

/// Critically damped spring (exact integration: stable at any frame time, never overshoots).
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Crit {
    pub x: f64,
    pub v: f64,
}

impl Crit {
    pub fn at(x: f64) -> Crit {
        Crit { x, v: 0.0 }
    }

    /// Advance by `dt` s towards `target`; `omega` (rad/s) sets the lag (time constant 1/omega).
    pub fn step(&mut self, target: f64, omega: f64, dt: f64) {
        let d = self.x - target;
        let c = self.v + omega * d;
        let e = (-omega * dt).exp();
        let nd = (d + c * dt) * e;
        self.v = (c - omega * (d + c * dt)) * e;
        self.x = target + nd;
    }

    pub fn settled(&self, target: f64) -> bool {
        (self.x - target).abs() < 0.5 && self.v.abs() < 8.0
    }
}

/// Drag-follow lag: time constant ~35 ms. Close enough to feel attached, enough to read as weight.
pub const FOLLOW_OMEGA: f64 = 28.0;

/// Clamp a window rect fully inside `area`.
pub fn clamp_rect(r: Rect, area: Rect) -> Rect {
    let max_x = area.x + (area.w - r.w).max(0);
    let max_y = area.y + (area.h - r.h).max(0);
    Rect { x: r.x.clamp(area.x, max_x), y: r.y.clamp(area.y, max_y), ..r }
}

/// Where a released window comes to rest: inside the work area, and sitting on its bottom edge (the
/// taskbar / dock "floor") when dropped within `snap` px of it.
pub fn rest_rect(r: Rect, work: Rect, snap: i32) -> Rect {
    let mut t = clamp_rect(r, work);
    let floor = work.y + work.h - t.h;
    if floor - t.y <= snap {
        t.y = floor;
    }
    t
}

/// Biggest stage scale used by the stretch takeover.
pub const TAKEOVER_MAX_SCALE: i64 = 8;

/// Stage scale for the stretch takeover: the window takes about two thirds of the work-area height
/// (in logical px), never smaller than the current scale.
pub fn takeover_scale(work_h_logical: f64, stage_h: f64, current: i64) -> i64 {
    ((work_h_logical * 0.66 / stage_h).floor() as i64).clamp(current.max(1), TAKEOVER_MAX_SCALE.max(current))
}

/// What to do when a tween arrives.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum After {
    Nothing,
    Persist,
    TakeoverArrived,
    TakeoverHome,
}

/// The overlay window's motion state (one at a time; idle = no animator frames, zero CPU).
#[derive(Clone, Copy, Debug, Default)]
pub enum Motion {
    #[default]
    Idle,
    /// Following the cursor: target = origin + (cursor - grab), chased by a critically damped spring.
    Drag { grab: (f64, f64), origin: (f64, f64), x: Crit, y: Crit },
    /// Released: the same spring eases the window into its resting place, then it lands.
    Settle { x: Crit, y: Crit, to: (i32, i32), impact: f64 },
    /// Eased travel between two poses (position and whole-number scale).
    Tween { from: Pose, to: Pose, elapsed: f64, ms: u64, then: After },
}

/// Inputs of one animator frame.
#[derive(Clone, Copy, Debug)]
pub struct FrameIn {
    pub dt: f64,
    /// current window rect
    pub cur: Rect,
    /// monitor scale factor
    pub sf: f64,
    /// global cursor (physical px)
    pub cursor: Option<(f64, f64)>,
    /// work area of the monitor under the cursor
    pub work: Option<Rect>,
    /// stage size in logical px
    pub stage: (f64, f64),
}

/// Result of one animator frame.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct FrameOut {
    /// where the window should be now
    pub rect: Option<Rect>,
    /// window velocity (physical px/s) while dragging / settling
    pub vel: Option<(f64, f64)>,
    /// the drag settle finished: impact 0..1
    pub landed: Option<f64>,
    /// a tween arrived
    pub arrived: Option<After>,
}

/// Settle spring: a bit softer than the follow, so the drop reads as easing into place.
pub const SETTLE_OMEGA: f64 = 20.0;

/// Drag target for a cursor position, clamped to the work area.
pub fn drag_target(grab: (f64, f64), origin: (f64, f64), cursor: (f64, f64), size: (i32, i32), work: Option<Rect>) -> (f64, f64) {
    let (tx, ty) = (origin.0 + cursor.0 - grab.0, origin.1 + cursor.1 - grab.1);
    match work {
        Some(w) => {
            let r = clamp_rect(Rect { x: tx.round() as i32, y: ty.round() as i32, w: size.0, h: size.1 }, w);
            // keep sub-pixel precision when not clamped
            (if r.x == tx.round() as i32 { tx } else { r.x as f64 }, if r.y == ty.round() as i32 { ty } else { r.y as f64 })
        }
        None => (tx, ty),
    }
}

/// Advance the motion state by one frame.
pub fn step(m: &mut Motion, i: FrameIn) -> FrameOut {
    let mut out = FrameOut::default();
    match *m {
        Motion::Idle => {}
        Motion::Drag { grab, origin, mut x, mut y } => {
            let (tx, ty) = match i.cursor {
                Some(c) => drag_target(grab, origin, c, (i.cur.w, i.cur.h), i.work),
                None => (x.x, y.x),
            };
            x.step(tx, FOLLOW_OMEGA, i.dt);
            y.step(ty, FOLLOW_OMEGA, i.dt);
            out.rect = Some(Rect { x: x.x.round() as i32, y: y.x.round() as i32, ..i.cur });
            out.vel = Some((x.v, y.v));
            *m = Motion::Drag { grab, origin, x, y };
        }
        Motion::Settle { mut x, mut y, to, impact } => {
            x.step(to.0 as f64, SETTLE_OMEGA, i.dt);
            y.step(to.1 as f64, SETTLE_OMEGA, i.dt);
            if x.settled(to.0 as f64) && y.settled(to.1 as f64) {
                out.rect = Some(Rect { x: to.0, y: to.1, ..i.cur });
                out.vel = Some((0.0, 0.0));
                out.landed = Some(impact);
                *m = Motion::Idle;
            } else {
                out.rect = Some(Rect { x: x.x.round() as i32, y: y.x.round() as i32, ..i.cur });
                out.vel = Some((x.v, y.v));
                *m = Motion::Settle { x, y, to, impact };
            }
        }
        Motion::Tween { from, to, elapsed, ms, then } => {
            let elapsed = elapsed + i.dt;
            let p = (elapsed * 1000.0 / ms.max(1) as f64).min(1.0);
            let pose = lerp_pose(from, to, ease_in_out_cubic(p));
            out.rect = Some(pose.rect(i.stage, i.sf));
            if p >= 1.0 {
                out.arrived = Some(then);
                *m = Motion::Idle;
            } else {
                *m = Motion::Tween { from, to, elapsed, ms, then };
            }
        }
    }
    out
}

/// Turn a drag into a settle at release: rest place = clamp + floor snap; impact from release speed.
pub fn release(m: &Motion, cursor: Option<(f64, f64)>, size: (i32, i32), work: Option<Rect>, snap: i32, sf: f64) -> Motion {
    let Motion::Drag { grab, origin, x, y } = *m else { return *m };
    let (tx, ty) = match cursor {
        Some(c) => drag_target(grab, origin, c, size, work),
        None => (x.x, y.x),
    };
    let r = Rect { x: tx.round() as i32, y: ty.round() as i32, w: size.0, h: size.1 };
    let to = match work {
        Some(w) => rest_rect(r, w, snap),
        None => r,
    };
    let fall = (to.y as f64 - y.x).max(0.0) / sf;
    let impact = ((x.v.hypot(y.v) / sf) / 1500.0 + fall / 300.0).clamp(0.3, 1.0);
    Motion::Settle { x, y, to: (to.x, to.y), impact }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fin(cur: Rect, cursor: (f64, f64)) -> FrameIn {
        FrameIn { dt: 1.0 / 60.0, cur, sf: 1.0, cursor: Some(cursor), work: Some(WORK), stage: (128.0, 112.0) }
    }

    #[test]
    fn drag_follows_with_lag_then_release_settles_and_lands() {
        let cur = Rect { x: 500, y: 400, w: 256, h: 224 };
        let mut m = Motion::Drag { grab: (600.0, 500.0), origin: (500.0, 400.0), x: Crit::at(500.0), y: Crit::at(400.0) };
        let mut last = cur;
        for k in 1..=30 {
            let o = step(&mut m, fin(last, (600.0 + k as f64 * 8.0, 500.0)));
            let r = o.rect.unwrap();
            assert!(r.x >= last.x, "never moves backwards");
            last = r;
        }
        assert!(last.x < 500 + 240 && last.x > 500 + 180, "lags slightly: {}", last.x);
        // drop near the floor: snaps down onto the work-area bottom and lands once
        m = release(&m, Some((740.0, 1100.0)), (256, 224), Some(WORK), 40, 1.0);
        let mut landed = None;
        for _ in 0..120 {
            let o = step(&mut m, fin(last, (740.0, 1100.0)));
            if let Some(r) = o.rect {
                last = r;
            }
            if o.landed.is_some() {
                landed = o.landed;
                break;
            }
        }
        assert!(landed.is_some());
        assert_eq!(last.y, 1040 - 224);
        assert!(matches!(m, Motion::Idle));
    }

    #[test]
    fn drag_target_is_clamped_to_the_work_area() {
        let t = drag_target((0.0, 0.0), (100.0, 100.0), (5000.0, -5000.0), (256, 224), Some(WORK));
        assert_eq!(t, ((1920 - 256) as f64, 0.0));
    }

    #[test]
    fn tween_steps_whole_scales_and_reports_arrival() {
        let a = Pose { ax: 500.0, ay: 900.0, scale: 2 };
        let b = Pose { ax: 960.0, ay: 800.0, scale: 5 };
        let mut m = Motion::Tween { from: a, to: b, elapsed: 0.0, ms: 600, then: After::TakeoverArrived };
        let mut arrived = None;
        let mut sizes = Vec::new();
        for _ in 0..60 {
            let o = step(&mut m, fin(Rect { x: 0, y: 0, w: 1, h: 1 }, (0.0, 0.0)));
            let r = o.rect.unwrap();
            assert_eq!(r.w % 128, 0);
            if sizes.last() != Some(&r.w) {
                sizes.push(r.w);
            }
            if o.arrived.is_some() {
                arrived = o.arrived;
                assert_eq!(r, b.rect((128.0, 112.0), 1.0));
                break;
            }
        }
        assert_eq!(arrived, Some(After::TakeoverArrived));
        assert_eq!(sizes, vec![256, 384, 512, 640]);
    }

    #[test]
    fn takeover_scale_fits_two_thirds_of_the_screen() {
        assert_eq!(takeover_scale(1040.0, 112.0, 2), 6);
        assert_eq!(takeover_scale(600.0, 112.0, 2), 3);
        assert_eq!(takeover_scale(300.0, 112.0, 2), 2); // tiny screen: never shrinks
        assert_eq!(takeover_scale(5000.0, 112.0, 2), TAKEOVER_MAX_SCALE);
    }

    #[test]
    fn easing_is_monotonic_and_pinned_at_the_ends() {
        assert_eq!(ease_in_out_cubic(0.0), 0.0);
        assert_eq!(ease_in_out_cubic(1.0), 1.0);
        assert!((ease_in_out_cubic(0.5) - 0.5).abs() < 1e-12);
        assert_eq!(ease_in_out_cubic(-3.0), 0.0);
        assert_eq!(ease_in_out_cubic(7.0), 1.0);
        let mut prev = 0.0;
        for i in 1..=100 {
            let e = ease_in_out_cubic(i as f64 / 100.0);
            assert!(e >= prev);
            prev = e;
        }
        // gentle start and stop
        assert!(ease_in_out_cubic(0.1) < 0.01 && ease_in_out_cubic(0.9) > 0.99);
    }

    #[test]
    fn tween_time_grows_with_distance_within_bounds() {
        assert_eq!(tween_ms(0.0), 240);
        assert!(tween_ms(200.0) > tween_ms(50.0));
        assert_eq!(tween_ms(10_000.0), 900);
    }

    #[test]
    fn pose_roundtrips_and_keeps_the_bottom_centre() {
        let r = Rect { x: 100, y: 200, w: 256, h: 224 };
        let p = Pose::of(r, 2);
        assert_eq!(p.rect((128.0, 112.0), 1.0), r);
        let big = Pose { scale: 4, ..p }.rect((128.0, 112.0), 1.0);
        assert_eq!((big.w, big.h), (512, 448));
        assert_eq!(big.x + big.w / 2, r.x + r.w / 2);
        assert_eq!(big.y + big.h, r.y + r.h);
        let hi = Pose { scale: 2, ..p }.rect((128.0, 112.0), 1.5);
        assert_eq!((hi.w, hi.h), (384, 336));
    }

    #[test]
    fn scale_tween_only_passes_whole_scales() {
        let a = Pose { ax: 0.0, ay: 0.0, scale: 2 };
        let b = Pose { ax: 1000.0, ay: -500.0, scale: 6 };
        let mut seen = Vec::new();
        for i in 0..=60 {
            let p = lerp_pose(a, b, ease_in_out_cubic(i as f64 / 60.0));
            if seen.last() != Some(&p.scale) {
                seen.push(p.scale);
            }
        }
        assert_eq!(seen, vec![2, 3, 4, 5, 6]);
        assert_eq!(lerp_pose(a, b, 1.0), b);
    }

    #[test]
    fn crit_spring_follows_without_overshoot_and_settles() {
        let mut s = Crit::at(0.0);
        let mut max: f64 = 0.0;
        for _ in 0..60 {
            s.step(100.0, FOLLOW_OMEGA, 1.0 / 60.0);
            max = max.max(s.x);
        }
        assert!(max <= 100.0 + 1e-9, "overshoot {max}");
        assert!(s.settled(100.0));
        // lags a moving target a little, but not much
        let mut s = Crit::at(0.0);
        let mut target = 0.0;
        for _ in 0..30 {
            target += 10.0;
            s.step(target, FOLLOW_OMEGA, 1.0 / 60.0);
        }
        let lag = target - s.x;
        assert!(lag > 5.0 && lag < 40.0, "lag {lag}");
    }

    #[test]
    fn crit_spring_is_stable_with_long_frames() {
        let mut s = Crit::at(0.0);
        s.step(50.0, FOLLOW_OMEGA, 0.5); // a stalled frame must not explode
        assert!(s.x > 0.0 && s.x <= 50.0);
    }

    const WORK: Rect = Rect { x: 0, y: 0, w: 1920, h: 1040 };

    #[test]
    fn rest_rect_clamps_and_snaps_to_the_floor() {
        let r = rest_rect(Rect { x: -40, y: 790, w: 256, h: 224 }, WORK, 40);
        assert_eq!((r.x, r.y), (0, 1040 - 224));
        let r = rest_rect(Rect { x: 500, y: 400, w: 256, h: 224 }, WORK, 40);
        assert_eq!((r.x, r.y), (500, 400)); // mid-air drops stay put
        let r = rest_rect(Rect { x: 500, y: 5000, w: 256, h: 224 }, WORK, 40);
        assert_eq!(r.y, 1040 - 224);
    }
}
