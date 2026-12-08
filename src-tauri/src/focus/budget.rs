//! Pure time-budget state machine for Focus Guard. It sees one `Sample` (the category of the foreground
//! window, never a title) every 2 s plus some gates, and returns `Action`s for the shell to carry out.
//!
//! Escalation, per episode (always playful, never hostile):
//!   1. nudge      continuous time on a category (or the optional daily total) went over its budget
//!   2. visit      still there 2 min of dwell time after the nudge: the critter travels to the window edge
//!   3. close      optional: 2 min into the visit, a 10 s cancellable countdown, then Ctrl+W / Cmd+W
//! "Back to work" resets the timer, "5 more minutes" snoozes the episode, dragging the critter away
//! snoozes it too. Short glances away bridge the streak; 2 min away resets it.

use super::Category;

pub const AWAY_RESET_MS: i64 = 120_000;
pub const DISTRACT_AFTER_MS: i64 = 120_000;
pub const CLOSE_AFTER_MS: i64 = 120_000;
pub const COUNTDOWN_MS: i64 = 10_000;
pub const SNOOZE_MS: i64 = 300_000;
/// Off the distracting window this long ends a visit (two missed samples).
pub const LEAVE_MS: i64 = 6_000;
/// No new nudge this long after a visit ended on its own / after "Back to work".
pub const QUIET_AFTER_END_MS: i64 = 180_000;
pub const QUIET_AFTER_BACK_MS: i64 = 120_000;
/// A sample gap longer than this (sleep, hibernate) only counts this much.
const MAX_DT_MS: i64 = 6_000;

#[derive(Clone, Copy, Debug)]
pub struct Cfg {
    pub enabled: bool,
    /// Allowed continuous minutes per category (index = `Category::idx`).
    pub budget_min: [u32; 3],
    /// 0 = off.
    pub daily_total_min: u32,
    pub close_tab: bool,
}

/// What the foreground window is, reduced to what the state machine may know.
#[derive(Clone, Copy, Debug, Default)]
pub struct Sample {
    pub category: Option<Category>,
    /// Opaque window id (0 = unknown).
    pub window: u64,
    /// It is a known browser showing a non-game category: Ctrl+W / Cmd+W is an option.
    pub closable: bool,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Gate {
    /// Paused from the tray: nothing is counted or done.
    pub paused: bool,
    /// Do-not-disturb hours, a Pomodoro break, or the companion is hidden: usage is not counted against the
    /// budget and any visit ends.
    pub suppressed: bool,
    /// Peek mode (fullscreen app in front): nudges only.
    pub peeking: bool,
    /// The user is typing heavily right now: never escalate into a visit or a close.
    pub typing: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum EndReason {
    Back,
    Snooze,
    Left,
    Closed,
    Peek,
    Dragged,
    Off,
}

impl EndReason {
    pub fn key(self) -> &'static str {
        match self {
            EndReason::Back => "back",
            EndReason::Snooze => "snooze",
            EndReason::Left => "left",
            EndReason::Closed => "closed",
            EndReason::Peek => "peek",
            EndReason::Dragged => "dragged",
            EndReason::Off => "off",
        }
    }
}

#[derive(Clone, Debug, PartialEq)]
pub enum Action {
    Nudge { cat: Category, minutes: u32, daily: bool },
    StartVisit { cat: Category, window: u64, closable: bool },
    Retarget { window: u64 },
    CloseCountdown { seconds: u32 },
    CloseNow { window: u64 },
    CloseCancelled,
    EndVisit { reason: EndReason },
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Level {
    Nudged,
    Visiting { window: u64, visit_ms: i64 },
    Closing { window: u64, ends_at: i64 },
    Snoozed { until: i64 },
}

#[derive(Clone, Copy, Debug)]
struct Episode {
    cat: Category,
    level: Level,
    /// Time on the category since the nudge (drives the visit).
    dwell_ms: i64,
    /// Time away from the category (consecutive).
    gone_ms: i64,
}

impl Episode {
    fn visiting(&self) -> bool {
        matches!(self.level, Level::Visiting { .. } | Level::Closing { .. })
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Stats {
    pub day: u32,
    pub minutes_ms: [i64; 3],
    pub nudges: u32,
    pub visits: u32,
    pub closes: u32,
}

#[derive(Debug, Default)]
pub struct Tracker {
    streak_ms: [i64; 3],
    away_ms: [i64; 3],
    total_ms: i64,
    pub stats: Stats,
    episode: Option<Episode>,
    quiet_until: i64,
    last_ms: Option<i64>,
}

fn mins(ms: i64) -> u32 {
    ((ms as f64) / 60_000.0).round().max(0.0) as u32
}

impl Tracker {
    pub fn new(day: u32) -> Self {
        Tracker { stats: Stats { day, ..Stats::default() }, ..Tracker::default() }
    }

    /// Restore persisted counters (same day only; the caller checks).
    pub fn restore(&mut self, s: Stats) {
        self.total_ms = s.minutes_ms.iter().sum();
        self.stats = s;
    }

    pub fn in_visit(&self) -> bool {
        self.episode.is_some_and(|e| e.visiting())
    }

    fn roll_day(&mut self, day: u32) {
        self.stats = Stats { day, ..Stats::default() };
        self.total_ms = 0;
    }

    fn exceeded(&self, c: Category, cfg: &Cfg) -> Option<bool> {
        if self.streak_ms[c.idx()] >= cfg.budget_min[c.idx()] as i64 * 60_000 {
            return Some(false);
        }
        if cfg.daily_total_min > 0 && self.total_ms >= cfg.daily_total_min as i64 * 60_000 {
            return Some(true);
        }
        None
    }

    fn end_episode(&mut self, reason: EndReason, out: &mut Vec<Action>) {
        if let Some(e) = self.episode.take() {
            if e.visiting() {
                out.push(Action::EndVisit { reason });
            }
        }
    }

    /// Advance by one sample. `now` is monotonic ms, `day` a local day key (yyyymmdd).
    pub fn tick(&mut self, now: i64, day: u32, s: &Sample, cfg: &Cfg, gate: &Gate) -> Vec<Action> {
        let mut out = Vec::new();
        if day != self.stats.day {
            self.roll_day(day);
        }
        let dt = self.last_ms.map_or(0, |l| (now - l).clamp(0, MAX_DT_MS));
        self.last_ms = Some(now);
        if !cfg.enabled || gate.paused {
            self.end_episode(EndReason::Off, &mut out);
            return out;
        }
        if let Some(c) = s.category {
            self.stats.minutes_ms[c.idx()] += dt;
        }
        if gate.suppressed {
            self.end_episode(EndReason::Off, &mut out);
            return out;
        }

        // continuous streaks: time on a category extends its streak; 2 min away from it resets it
        for c in Category::ALL {
            if s.category == Some(c) {
                self.streak_ms[c.idx()] += dt;
                self.away_ms[c.idx()] = 0;
            } else {
                self.away_ms[c.idx()] += dt;
                if self.away_ms[c.idx()] >= AWAY_RESET_MS {
                    self.streak_ms[c.idx()] = 0;
                }
            }
        }
        if s.category.is_some() {
            self.total_ms += dt;
        }

        let mut ep = self.episode.take();
        if let Some(e) = ep.as_mut() {
            let here = s.category == Some(e.cat);
            e.gone_ms = if here { 0 } else { e.gone_ms + dt };
            let can_close = cfg.close_tab && s.closable && e.cat != Category::Games;
            let mut drop_it = false;
            match e.level {
                Level::Nudged => {
                    if here {
                        e.dwell_ms += dt;
                        if e.dwell_ms >= DISTRACT_AFTER_MS && !gate.peeking && !gate.typing {
                            e.level = Level::Visiting { window: s.window, visit_ms: 0 };
                            self.stats.visits += 1;
                            out.push(Action::StartVisit { cat: e.cat, window: s.window, closable: can_close });
                        }
                    } else if e.gone_ms >= AWAY_RESET_MS {
                        drop_it = true;
                    }
                }
                Level::Visiting { window, visit_ms } => {
                    if gate.peeking {
                        e.level = Level::Nudged;
                        out.push(Action::EndVisit { reason: EndReason::Peek });
                    } else if !here {
                        if e.gone_ms >= LEAVE_MS {
                            drop_it = true;
                            out.push(Action::EndVisit { reason: EndReason::Left });
                            self.quiet_until = now + QUIET_AFTER_END_MS;
                        }
                    } else {
                        let mut window = window;
                        if s.window != 0 && s.window != window {
                            window = s.window;
                            out.push(Action::Retarget { window });
                        }
                        let visit_ms = visit_ms + dt;
                        e.level = Level::Visiting { window, visit_ms };
                        if can_close && visit_ms >= CLOSE_AFTER_MS && !gate.typing {
                            e.level = Level::Closing { window, ends_at: now + COUNTDOWN_MS };
                            out.push(Action::CloseCountdown { seconds: (COUNTDOWN_MS / 1000) as u32 });
                        }
                    }
                }
                Level::Closing { window, ends_at } => {
                    if gate.peeking {
                        e.level = Level::Nudged;
                        out.push(Action::CloseCancelled);
                        out.push(Action::EndVisit { reason: EndReason::Peek });
                    } else if !here || s.window != window || !can_close || gate.typing {
                        // the page changed under us (or the user is typing in it): never close anything
                        out.push(Action::CloseCancelled);
                        e.level = Level::Visiting { window: if here && s.window != 0 { s.window } else { window }, visit_ms: 0 };
                    } else if now >= ends_at {
                        out.push(Action::CloseNow { window });
                        out.push(Action::EndVisit { reason: EndReason::Closed });
                        self.stats.closes += 1;
                        self.streak_ms[e.cat.idx()] = 0;
                        self.quiet_until = now + QUIET_AFTER_END_MS;
                        drop_it = true;
                    }
                }
                Level::Snoozed { until } => {
                    if now >= until || e.gone_ms >= AWAY_RESET_MS {
                        drop_it = true;
                    }
                }
            }
            if drop_it {
                ep = None;
            }
        } else if let Some(c) = s.category {
            if now >= self.quiet_until {
                if let Some(daily) = self.exceeded(c, cfg) {
                    let minutes = mins(if daily { self.total_ms } else { self.streak_ms[c.idx()] });
                    self.stats.nudges += 1;
                    ep = Some(Episode { cat: c, level: Level::Nudged, dwell_ms: 0, gone_ms: 0 });
                    out.push(Action::Nudge { cat: c, minutes, daily });
                }
            }
        }
        self.episode = ep;
        out
    }

    /// "Back to work": the continuous timer restarts.
    pub fn back(&mut self, now: i64) -> Vec<Action> {
        let mut out = Vec::new();
        if let Some(e) = self.episode {
            self.streak_ms[e.cat.idx()] = 0;
            self.quiet_until = now + QUIET_AFTER_BACK_MS;
            if matches!(e.level, Level::Closing { .. }) {
                out.push(Action::CloseCancelled);
            }
            self.end_episode(EndReason::Back, &mut out);
        }
        out
    }

    /// "5 more minutes" / cancelling the close countdown / dragging the critter away.
    pub fn snooze(&mut self, now: i64, reason: EndReason) -> Vec<Action> {
        let mut out = Vec::new();
        if let Some(e) = self.episode.as_mut() {
            if matches!(e.level, Level::Closing { .. }) {
                out.push(Action::CloseCancelled);
            }
            if e.visiting() {
                out.push(Action::EndVisit { reason });
            }
            e.level = Level::Snoozed { until: now + SNOOZE_MS };
            e.dwell_ms = 0;
        }
        out
    }

    /// Focus Guard was switched off or paused: end whatever is going on.
    pub fn stop(&mut self) -> Vec<Action> {
        let mut out = Vec::new();
        self.end_episode(EndReason::Off, &mut out);
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SV: Category = Category::ShortVideo;
    const VID: Category = Category::Video;
    const S: i64 = 1000;
    const M: i64 = 60_000;

    fn cfg() -> Cfg {
        Cfg { enabled: true, budget_min: [10, 30, 20], daily_total_min: 0, close_tab: false }
    }
    fn on(c: Category) -> Sample {
        Sample { category: Some(c), window: 7, closable: c != Category::Games }
    }
    const OFF: Sample = Sample { category: None, window: 1, closable: false };

    /// Drives a tracker with 2 s samples.
    struct Run {
        t: Tracker,
        now: i64,
        cfg: Cfg,
        gate: Gate,
        day: u32,
    }
    impl Run {
        fn new() -> Self {
            let mut r = Run { t: Tracker::new(20260101), now: 1_000_000, cfg: cfg(), gate: Gate::default(), day: 20260101 };
            // the first sample only starts the clock (dt = 0); prime it so every later tick is a full 2 s
            r.t.tick(r.now, r.day, &OFF, &r.cfg, &r.gate);
            r
        }
        /// `ms` of the given sample, in 2 s ticks; returns every action emitted.
        fn go(&mut self, s: Sample, ms: i64) -> Vec<Action> {
            let mut all = Vec::new();
            for _ in 0..(ms / (2 * S)) {
                self.now += 2 * S;
                all.extend(self.t.tick(self.now, self.day, &s, &self.cfg, &self.gate));
            }
            all
        }
    }

    fn count(a: &[Action], f: impl Fn(&Action) -> bool) -> usize {
        a.iter().filter(|x| f(x)).count()
    }

    #[test]
    fn nothing_happens_within_budget() {
        let mut r = Run::new();
        assert!(r.go(on(SV), 9 * M).is_empty());
    }

    #[test]
    fn nudge_at_the_budget_exactly_once() {
        let mut r = Run::new();
        let a = r.go(on(SV), 10 * M);
        assert_eq!(a, vec![Action::Nudge { cat: SV, minutes: 10, daily: false }]);
        assert!(r.go(on(SV), 60 * S).is_empty(), "one nudge per episode");
        assert_eq!(r.t.stats.nudges, 1);
    }

    #[test]
    fn per_category_budgets() {
        let mut r = Run::new();
        assert!(r.go(on(VID), 29 * M).is_empty());
        assert_eq!(count(&r.go(on(VID), 2 * M), |a| matches!(a, Action::Nudge { cat: VID, .. })), 1);
    }

    #[test]
    fn a_short_glance_away_bridges_the_streak_but_two_minutes_resets_it() {
        let mut r = Run::new();
        r.go(on(SV), 6 * M);
        r.go(OFF, 90 * S); // < 2 min: streak survives
        assert_eq!(count(&r.go(on(SV), 5 * M), |a| matches!(a, Action::Nudge { .. })), 1, "6 + 4 min = 10");
        let mut r = Run::new();
        r.go(on(SV), 6 * M);
        r.go(OFF, 2 * M); // >= 2 min: reset
        assert!(r.go(on(SV), 9 * M).is_empty(), "streak restarted from 0");
        assert_eq!(count(&r.go(on(SV), 2 * M), |a| matches!(a, Action::Nudge { .. })), 1);
    }

    #[test]
    fn dont_count_gaps_between_samples() {
        let mut r = Run::new();
        r.go(on(SV), 60 * S);
        r.now += 3_600_000; // laptop slept for an hour
        let a = r.t.tick(r.now, r.day, &on(SV), &r.cfg, &r.gate);
        assert!(a.is_empty());
        assert!(r.go(on(SV), 8 * M).is_empty(), "the hour did not count");
    }

    #[test]
    fn daily_total_nudges_even_when_each_stretch_is_short() {
        let mut r = Run::new();
        r.cfg.daily_total_min = 12;
        for _ in 0..3 {
            r.go(on(SV), 5 * M);
            r.go(OFF, 3 * M);
        }
        // 15 minutes spread over 3 visits; the 12 minute total was crossed in the third
        assert_eq!(r.t.stats.nudges, 1);
        let mut r = Run::new();
        r.cfg.daily_total_min = 12;
        r.go(on(SV), 5 * M);
        r.go(OFF, 3 * M);
        r.go(on(SV), 5 * M);
        r.go(OFF, 3 * M);
        let a = r.go(on(VID), 3 * M);
        assert!(matches!(a[0], Action::Nudge { cat: VID, daily: true, minutes: 12 }), "{a:?}");
    }

    #[test]
    fn day_rollover_clears_the_counters() {
        let mut r = Run::new();
        r.cfg.daily_total_min = 5;
        r.go(on(SV), 4 * M);
        assert!(r.t.stats.minutes_ms[0] > 0);
        r.day = 20260102;
        r.go(on(SV), 2 * S);
        assert_eq!(r.t.stats.day, 20260102);
        assert!(r.t.stats.minutes_ms[0] <= 2 * S);
        assert_eq!(r.t.stats.nudges, 0);
    }

    #[test]
    fn visit_starts_two_minutes_of_dwell_after_the_nudge() {
        let mut r = Run::new();
        r.go(on(SV), 10 * M);
        assert!(r.go(on(SV), 110 * S).is_empty());
        let a = r.go(on(SV), 10 * S);
        assert_eq!(a, vec![Action::StartVisit { cat: SV, window: 7, closable: false }]);
        assert!(r.t.in_visit());
        assert_eq!(r.t.stats.visits, 1);
    }

    #[test]
    fn dwell_only_counts_time_on_the_page() {
        let mut r = Run::new();
        r.go(on(SV), 10 * M);
        r.go(on(SV), 60 * S);
        r.go(OFF, 90 * S);
        assert!(r.go(on(SV), 50 * S).is_empty(), "60 + 50 s < 2 min");
        assert_eq!(count(&r.go(on(SV), 20 * S), |a| matches!(a, Action::StartVisit { .. })), 1);
    }

    #[test]
    fn leaving_the_episode_for_two_minutes_forgets_it() {
        let mut r = Run::new();
        r.go(on(SV), 10 * M);
        r.go(OFF, 2 * M);
        // streak was reset by the 2 min away, so a fresh budget applies
        assert!(r.go(on(SV), 9 * M).is_empty());
        assert_eq!(count(&r.go(on(SV), 2 * M), |a| matches!(a, Action::Nudge { .. })), 1);
    }

    #[test]
    fn leaving_ends_a_visit_and_quiets_the_critter_for_a_while() {
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        assert!(r.t.in_visit());
        let a = r.go(OFF, 10 * S);
        assert_eq!(a, vec![Action::EndVisit { reason: EndReason::Left }]);
        assert!(!r.t.in_visit());
        // back on the page within the quiet period: no instant re-nudge
        assert!(r.go(on(SV), 60 * S).is_empty());
    }

    #[test]
    fn switching_to_another_window_of_the_same_site_retargets() {
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        let a = r.go(Sample { window: 99, ..on(SV) }, 2 * S);
        assert_eq!(a, vec![Action::Retarget { window: 99 }]);
    }

    #[test]
    fn back_to_work_resets_the_timer_and_ends_the_visit() {
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        let a = r.t.back(r.now);
        assert_eq!(a, vec![Action::EndVisit { reason: EndReason::Back }]);
        // 2 min of quiet, then a brand new 10 minute budget
        assert!(r.go(on(SV), 9 * M).is_empty());
        assert_eq!(count(&r.go(on(SV), 2 * M), |a| matches!(a, Action::Nudge { .. })), 1);
    }

    #[test]
    fn snooze_gives_five_minutes_then_nudges_again() {
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        let a = r.t.snooze(r.now, EndReason::Snooze);
        assert_eq!(a, vec![Action::EndVisit { reason: EndReason::Snooze }]);
        assert!(r.go(on(SV), 4 * M).is_empty());
        let a = r.go(on(SV), 2 * M);
        assert_eq!(count(&a, |x| matches!(x, Action::Nudge { .. })), 1, "{a:?}");
    }

    #[test]
    fn snooze_before_any_visit_just_silences_the_episode() {
        let mut r = Run::new();
        r.go(on(SV), 10 * M);
        assert!(r.t.snooze(r.now, EndReason::Snooze).is_empty());
        assert!(r.go(on(SV), 4 * M).is_empty());
    }

    #[test]
    fn close_is_off_by_default_and_never_for_games() {
        let mut r = Run::new();
        let a = r.go(on(SV), 20 * M);
        assert_eq!(count(&a, |x| matches!(x, Action::CloseCountdown { .. } | Action::CloseNow { .. })), 0);
        let mut r = Run::new();
        r.cfg.close_tab = true;
        let a = r.go(on(Category::Games), 40 * M);
        assert_eq!(count(&a, |x| matches!(x, Action::StartVisit { closable: false, .. })), 1, "{a:?}");
        assert_eq!(count(&a, |x| matches!(x, Action::CloseCountdown { .. } | Action::CloseNow { .. })), 0);
        // not a browser -> not closable
        let mut r = Run::new();
        r.cfg.close_tab = true;
        let a = r.go(Sample { closable: false, ..on(VID) }, 40 * M);
        assert_eq!(count(&a, |x| matches!(x, Action::CloseCountdown { .. } | Action::CloseNow { .. })), 0);
    }

    fn closing_run() -> (Run, Vec<Action>) {
        let mut r = Run::new();
        r.cfg.close_tab = true;
        // nudge 10:00, visit 12:00, countdown 14:00
        let a = r.go(on(SV), 14 * M + 2 * S);
        (r, a)
    }

    #[test]
    fn countdown_then_close_the_same_window() {
        let (mut r, a) = closing_run();
        assert!(a.contains(&Action::StartVisit { cat: SV, window: 7, closable: true }));
        assert_eq!(count(&a, |x| matches!(x, Action::CloseCountdown { seconds: 10 })), 1);
        assert_eq!(count(&a, |x| matches!(x, Action::CloseNow { .. })), 0);
        let a = r.go(on(SV), 10 * S);
        assert_eq!(
            a,
            vec![Action::CloseNow { window: 7 }, Action::EndVisit { reason: EndReason::Closed }]
        );
        assert_eq!(r.t.stats.closes, 1);
        // the tab is gone: a fresh budget, and a quiet spell
        assert!(r.go(on(SV), 60 * S).is_empty());
    }

    #[test]
    fn countdown_cancelled_by_the_user_snoozes() {
        let (mut r, _) = closing_run();
        r.go(on(SV), 4 * S);
        let a = r.t.snooze(r.now, EndReason::Snooze);
        assert_eq!(a, vec![Action::CloseCancelled, Action::EndVisit { reason: EndReason::Snooze }]);
        assert!(r.go(on(SV), 60 * S).is_empty(), "nothing closes");
    }

    #[test]
    fn never_closes_if_the_window_or_page_changed_during_the_countdown() {
        for s in [Sample { window: 8, ..on(SV) }, OFF, Sample { closable: false, ..on(SV) }] {
            let (mut r, _) = closing_run();
            let a = r.go(s, 2 * S);
            assert!(a.contains(&Action::CloseCancelled), "{a:?}");
            let a = r.go(s, 20 * S);
            assert_eq!(count(&a, |x| matches!(x, Action::CloseNow { .. })), 0, "{a:?}");
        }
    }

    #[test]
    fn heavy_typing_cancels_the_countdown_and_blocks_escalation() {
        let (mut r, _) = closing_run();
        r.gate.typing = true;
        let a = r.go(on(SV), 2 * S);
        assert!(a.contains(&Action::CloseCancelled));
        let a = r.go(on(SV), 30 * S);
        assert_eq!(count(&a, |x| matches!(x, Action::CloseNow { .. } | Action::CloseCountdown { .. })), 0);
        let mut r = Run::new();
        r.gate.typing = true;
        let a = r.go(on(SV), 20 * M);
        assert_eq!(count(&a, |x| matches!(x, Action::Nudge { .. })), 1, "nudges are fine");
        assert_eq!(count(&a, |x| matches!(x, Action::StartVisit { .. })), 0, "no visit while typing");
        r.gate.typing = false;
        assert_eq!(count(&r.go(on(SV), 2 * S), |x| matches!(x, Action::StartVisit { .. })), 1);
    }

    #[test]
    fn peek_mode_only_nudges_and_ends_a_running_visit() {
        let mut r = Run::new();
        r.gate.peeking = true;
        let a = r.go(on(SV), 20 * M);
        assert_eq!(count(&a, |x| matches!(x, Action::Nudge { .. })), 1);
        assert_eq!(count(&a, |x| matches!(x, Action::StartVisit { .. })), 0);
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        assert!(r.t.in_visit());
        r.gate.peeking = true;
        let a = r.go(on(SV), 2 * S);
        assert_eq!(a, vec![Action::EndVisit { reason: EndReason::Peek }]);
    }

    #[test]
    fn dnd_and_pomodoro_breaks_freeze_the_budget_and_end_visits() {
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        r.gate.suppressed = true;
        let a = r.go(on(SV), 2 * S);
        assert_eq!(a, vec![Action::EndVisit { reason: EndReason::Off }]);
        assert!(r.go(on(SV), 60 * M).is_empty(), "an hour of break time is allowed and uncounted");
        r.gate.suppressed = false;
        // streak was frozen, still over budget -> a new nudge right away is fine
        let a = r.go(on(SV), 2 * S);
        assert_eq!(count(&a, |x| matches!(x, Action::Nudge { .. })), 1);
        // but the minutes were still recorded for the Today panel
        assert!(r.t.stats.minutes_ms[0] > 70 * M);
    }

    #[test]
    fn paused_counts_nothing_at_all() {
        let mut r = Run::new();
        r.gate.paused = true;
        assert!(r.go(on(SV), 30 * M).is_empty());
        assert_eq!(r.t.stats.minutes_ms, [0, 0, 0]);
    }

    #[test]
    fn disabled_does_nothing_and_ends_a_visit() {
        let mut r = Run::new();
        r.go(on(SV), 12 * M);
        r.cfg.enabled = false;
        assert_eq!(r.go(on(SV), 2 * S), vec![Action::EndVisit { reason: EndReason::Off }]);
        assert!(r.go(on(SV), 30 * M).is_empty());
    }

    #[test]
    fn stats_track_minutes_per_category() {
        let mut r = Run::new();
        r.go(on(SV), 3 * M);
        r.go(on(VID), 2 * M);
        r.go(OFF, 5 * M);
        assert_eq!(r.t.stats.minutes_ms[0], 3 * M);
        assert_eq!(r.t.stats.minutes_ms[1], 2 * M);
        assert_eq!(r.t.stats.minutes_ms[2], 0);
    }
}
