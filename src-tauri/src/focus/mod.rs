//! Focus Guard: an opt-in companion feature. Every 2 s it classifies the foreground window into a category
//! (short video & social / video / games), keeps per-category time budgets, and lets the critter nudge you,
//! walk over to the window's top edge and (only if you turn that on) close the distracting browser tab.
//!
//! PRIVACY - this is the one feature that reads window titles (and, on Windows, the browser's address bar):
//!   * it is OFF by default; nothing is read until the user enables it in Settings > Focus Guard;
//!   * titles, addresses and app names live in memory only, for the duration of one `step`, just to match the rules;
//!     they are never stored, logged (CRITTER_DEBUG prints the category only), synced or sent anywhere,
//!     and they never reach the webview (events carry a category and counters);
//!   * only per-category minute counters for today are kept, in a local file (`focus-today.json`).
//!
//! Layout: `classify` (pure rules), `budget` (pure state machine), `travel` (overlay trip + geometry),
//! and one platform file (`win` / `mac` / `linux` / `other`) exposed as `sys`.

pub mod budget;
pub mod classify;
pub mod travel;

#[cfg(windows)]
#[path = "win.rs"]
mod sys;
#[cfg(target_os = "macos")]
#[path = "mac.rs"]
mod sys;
#[cfg(target_os = "linux")]
#[path = "linux.rs"]
mod sys;
#[cfg(not(any(windows, target_os = "macos", target_os = "linux")))]
#[path = "other.rs"]
mod sys;

use crate::scheduler::reminders::{is_dnd_active, local_of, Clock, SystemClock};
use crate::{state, store, winmgr};
use budget::{Action, Cfg, EndReason, Gate, Sample, Stats, Tracker};
use chrono::Datelike;
use parking_lot::Mutex;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicI64, AtomicU64, AtomicU8, Ordering};
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Category {
    ShortVideo,
    Video,
    Games,
}

impl Category {
    pub const ALL: [Category; 3] = [Category::ShortVideo, Category::Video, Category::Games];
    pub fn idx(self) -> usize {
        self as usize
    }
    pub fn key(self) -> &'static str {
        match self {
            Category::ShortVideo => "shortVideo",
            Category::Video => "video",
            Category::Games => "games",
        }
    }
    pub fn from_key(k: &str) -> Option<Category> {
        Category::ALL.into_iter().find(|c| c.key() == k)
    }
}

/// The foreground window as the OS reports it. SENSITIVE: never log it, store it or send it anywhere.
pub struct Fg {
    /// Lower-cased process / bundle / WM_CLASS name.
    pub app: String,
    pub title: String,
    /// Address-bar text of a browser window ("" when unknown or not a browser). Windows only for now.
    pub url: String,
    /// Opaque window id (HWND / CGWindowNumber / X window).
    pub window: u64,
    pub pid: u32,
}

impl std::fmt::Debug for Fg {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Fg(<redacted>)")
    }
}

/// What this OS lets Focus Guard see / do.
#[derive(Clone, Copy, Debug)]
pub struct Caps {
    pub titles: bool,
    pub can_close: bool,
    pub platform: &'static str,
}

const POLL_ENABLED_MS: u64 = 2000;
const POLL_DISABLED_MS: u64 = 4000;
const PAUSE_MS: i64 = 3_600_000;
/// Keys per second that count as "typing heavily".
const HEAVY_KPS: u32 = 3;
const TYPING_HOLD_MS: u64 = 4000;
const OVERLAY_TITLE: &str = "CodeCritter";

static TRACKER: OnceLock<Mutex<Tracker>> = OnceLock::new();
static STARTED: OnceLock<Instant> = OnceLock::new();
/// Epoch ms until which the tray pause holds (0 = not paused).
static PAUSED_UNTIL: AtomicI64 = AtomicI64::new(0);
static TYPING_UNTIL: AtomicU64 = AtomicU64::new(0);
/// 0 = none, else category index + 1 (for the Today panel).
static ACTIVE: AtomicU8 = AtomicU8::new(0);

fn tracker() -> &'static Mutex<Tracker> {
    TRACKER.get_or_init(|| Mutex::new(Tracker::new(day_key())))
}

fn mono_ms() -> i64 {
    STARTED.get_or_init(Instant::now).elapsed().as_millis() as i64
}

fn epoch_ms() -> i64 {
    SystemClock.now_ms()
}

fn day_key() -> u32 {
    let d = chrono::Local::now();
    (d.year().max(0) as u32) * 10_000 + d.month() * 100 + d.day()
}

fn day_label(key: u32) -> String {
    format!("{:04}-{:02}-{:02}", key / 10_000, key / 100 % 100, key % 100)
}

fn debug() -> bool {
    std::env::var_os("CRITTER_DEBUG").is_some()
}

/// Called by the input hook with the current keys/sec (a count; key identities never get here).
pub fn note_input(keys_per_sec: u32) {
    if keys_per_sec >= HEAVY_KPS {
        TYPING_UNTIL.store(epoch_ms().max(0) as u64 + TYPING_HOLD_MS, Ordering::Relaxed);
    }
}

fn typing_now() -> bool {
    TYPING_UNTIL.load(Ordering::Relaxed) > epoch_ms().max(0) as u64
}

/* ---- settings ---- */

struct Config {
    cfg: Cfg,
    rules: Vec<classify::Rule>,
}

impl Config {
    fn from_settings(s: &Value) -> Config {
        let f = &s["focus"];
        let budget = |key: &str, default: u32| -> u32 {
            f["budgets"][key].as_f64().filter(|v| v.is_finite()).map_or(default, |v| v.round().clamp(1.0, 480.0) as u32)
        };
        Config {
            cfg: Cfg {
                enabled: f["enabled"].as_bool().unwrap_or(false),
                budget_min: [budget("shortVideo", 10), budget("video", 30), budget("games", 20)],
                daily_total_min: f["dailyTotalMin"].as_f64().filter(|v| v.is_finite()).map_or(0, |v| v.round().clamp(0.0, 1440.0) as u32),
                close_tab: f["closeTab"].as_bool().unwrap_or(false),
            },
            rules: classify::parse_rules(&f["rules"]),
        }
    }
}

/* ---- the 2 s observation ---- */

/// Classify the foreground window. The address bar is only read when some rule asks for an address. `None` = it is our own overlay (clicking the critter): keep the last sample.
fn observe(rules: &[classify::Rule]) -> Option<Sample> {
    let want_url = rules.iter().any(|r| !r.url.is_empty());
    let Some(fg) = sys::foreground(want_url) else { return Some(Sample::default()) };
    if fg.pid == std::process::id() {
        // the overlay is not a place the user went to; our Settings window is "not distracting"
        return if fg.title == OVERLAY_TITLE { None } else { Some(Sample::default()) };
    }
    let category = classify::classify(rules, &fg.app, &fg.title, &fg.url);
    let closable = matches!(category, Some(Category::ShortVideo | Category::Video))
        && classify::is_browser(&fg.app)
        && sys::caps().can_close;
    Some(Sample { category, window: fg.window, closable })
    // `fg` (title, address, app name) is dropped here
}

fn gate_now(app: &AppHandle, settings: &Value) -> Gate {
    let epoch = epoch_ms();
    let dnd = is_dnd_active(settings, &local_of(&SystemClock, epoch));
    let pomo = crate::scheduler::pomodoro_state(app);
    let on_break = matches!(pomo["phase"].as_str(), Some("break" | "longBreak"));
    Gate {
        paused: PAUSED_UNTIL.load(Ordering::Relaxed) > epoch,
        suppressed: dnd || on_break || state::is_hidden(app),
        peeking: state::is_peeking(app),
        typing: typing_now(),
    }
}

struct Loop {
    last: Sample,
    was_enabled: bool,
    was_paused: bool,
    logged: Option<Option<Category>>,
    saved: Stats,
    saved_at: i64,
    /// last streak signal sent to the overlay (category, fraction in 5% steps)
    streak: Option<(Option<Category>, Option<f64>)>,
}

fn step(app: &AppHandle, st: &mut Loop) -> bool {
    let settings = store::get(app);
    let conf = Config::from_settings(&settings);
    let gate = gate_now(app, &settings);
    if gate.paused != st.was_paused {
        st.was_paused = gate.paused;
        crate::tray::refresh(app);
    }
    if !conf.cfg.enabled {
        if st.was_enabled {
            st.was_enabled = false;
            ACTIVE.store(0, Ordering::Relaxed);
            let acts = tracker().lock().stop();
            perform_all(app, acts);
        }
        return false;
    }
    st.was_enabled = true;
    if let Some(s) = observe(&conf.rules) {
        st.last = s;
    }
    let sample = st.last;
    ACTIVE.store(sample.category.map_or(0, |c| c as u8 + 1), Ordering::Relaxed);
    if debug() && st.logged != Some(sample.category) {
        st.logged = Some(sample.category);
        eprintln!("[focus] category={}", sample.category.map_or("none", Category::key));
    }
    let (acts, stats, fraction) = {
        let mut t = tracker().lock();
        let acts = t.tick(mono_ms(), day_key(), &sample, &conf.cfg, &gate);
        let fraction = sample.category.map(|c| t.streak_fraction(c, &conf.cfg));
        (acts, t.stats.clone(), fraction)
    };
    perform_all(app, acts);
    // the overlay's scroll paper grows as a stretch nears its budget: category + a coarse fraction only
    let streak = (sample.category, fraction.map(|f| (f * 20.0).round() / 20.0));
    if st.streak != Some(streak) {
        st.streak = Some(streak);
        emit(app, json!({ "kind": "streak", "category": sample.category.map(Category::key), "fraction": streak.1.unwrap_or(0.0) }));
    }
    // counters (never titles) go to disk at most once a minute, or right away when an action happened
    let now = mono_ms();
    if stats != st.saved && now - st.saved_at >= 60_000 {
        save_stats(app, &stats);
        st.saved = stats;
        st.saved_at = now;
    }
    true
}

/* ---- actions ---- */

fn emit(app: &AppHandle, ev: Value) {
    winmgr::emit_overlay(app, "critter:focus", ev);
}

fn perform_all(app: &AppHandle, acts: Vec<Action>) {
    for a in acts {
        perform(app, a);
    }
}

fn perform(app: &AppHandle, a: Action) {
    if debug() {
        eprintln!("[focus] action {}", action_name(&a));
    }
    match a {
        Action::Nudge { cat, minutes, daily } => {
            emit(app, json!({ "kind": "nudge", "category": cat.key(), "minutes": minutes, "daily": daily }));
        }
        Action::StartVisit { cat, window, closable, can_snooze } => {
            emit(app, json!({ "kind": "visit-start", "category": cat.key(), "closable": closable, "canSnooze": can_snooze }));
            travel::send(travel::Cmd::Go(window));
        }
        Action::Retarget { window } => travel::send(travel::Cmd::Go(window)),
        Action::CloseCountdown { seconds } => emit(app, json!({ "kind": "close-countdown", "seconds": seconds })),
        Action::CloseNow { window } => {
            // sys::send_close_tab re-checks that this window is still the foreground one
            if sys::send_close_tab(window) {
                emit(app, json!({ "kind": "closed" }));
            } else {
                emit(app, json!({ "kind": "close-cancelled" }));
            }
        }
        Action::CloseCancelled => emit(app, json!({ "kind": "close-cancelled" })),
        Action::EndVisit { reason } => {
            emit(app, json!({ "kind": "visit-end", "reason": reason.key() }));
            match reason {
                EndReason::Peek => travel::send(travel::Cmd::Abort),
                EndReason::Dragged => {}
                _ => travel::send(travel::Cmd::Return),
            }
        }
    }
    save_now(app);
}

fn action_name(a: &Action) -> &'static str {
    match a {
        Action::Nudge { .. } => "nudge",
        Action::StartVisit { .. } => "start-visit",
        Action::Retarget { .. } => "retarget",
        Action::CloseCountdown { .. } => "close-countdown",
        Action::CloseNow { .. } => "close-now",
        Action::CloseCancelled => "close-cancelled",
        Action::EndVisit { .. } => "end-visit",
    }
}

/// Persist the counters after something notable happened.
fn save_now(app: &AppHandle) {
    let stats = tracker().lock().stats.clone();
    save_stats(app, &stats);
}

/// The user dragged the critter off its perch (called by the travel thread).
pub fn on_dragged(app: &AppHandle) {
    let acts = tracker().lock().snooze(mono_ms(), EndReason::Dragged);
    // the snooze was used up: the critter goes straight back (a fresh visit-start), no "home"
    let back_again = acts.iter().any(|a| matches!(a, Action::StartVisit { .. }));
    if !back_again {
        emit(app, json!({ "kind": "home" }));
    }
    perform_all(app, acts);
}

/* ---- commands (wrappers in commands.rs) ---- */

/// `back` | `snooze` | `cancel` pressed on the critter.
pub fn user_action(app: &AppHandle, action: &str) {
    let now = mono_ms();
    let acts = {
        let mut t = tracker().lock();
        match action {
            "back" => t.back(now),
            "stop" => t.stop_nudging(now),
            "snooze" => t.snooze(now, EndReason::Snooze),
            "cancel" => t.cancel_close(now),
            _ => Vec::new(),
        }
    };
    perform_all(app, acts);
}

/// Settings > Focus Guard "Today" panel.
pub fn today() -> Value {
    let t = tracker().lock();
    let m = |i: usize| (t.stats.minutes_ms[i] as f64 / 6000.0).round() / 10.0;
    let until = PAUSED_UNTIL.load(Ordering::Relaxed);
    json!({
        "day": day_label(t.stats.day),
        "minutes": { "shortVideo": m(0), "video": m(1), "games": m(2) },
        "nudges": t.stats.nudges,
        "visits": t.stats.visits,
        "closes": t.stats.closes,
        "pausedUntil": if until > epoch_ms() { json!(until) } else { Value::Null },
        "active": match ACTIVE.load(Ordering::Relaxed) { 0 => Value::Null, n => json!(Category::ALL[n as usize - 1].key()) },
    })
}

pub fn is_paused() -> bool {
    PAUSED_UNTIL.load(Ordering::Relaxed) > epoch_ms()
}

/// Pause for one hour (tray / Settings) or resume. Returns the epoch ms the pause lasts until.
pub fn set_paused(app: &AppHandle, on: bool) -> Option<i64> {
    let until = if on { epoch_ms() + PAUSE_MS } else { 0 };
    PAUSED_UNTIL.store(until, Ordering::Relaxed);
    if on {
        let acts = tracker().lock().stop();
        perform_all(app, acts);
    }
    crate::tray::refresh(app);
    on.then_some(until)
}

pub fn toggle_pause(app: &AppHandle) {
    set_paused(app, !is_paused());
}

pub fn caps_json() -> Value {
    let c = sys::caps();
    json!({ "titles": c.titles, "canClose": c.can_close, "platform": c.platform })
}

/* ---- today's counters on disk (minutes per category, nothing else) ---- */

fn stats_path(app: &AppHandle) -> Option<std::path::PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("focus-today.json"))
}

fn save_stats(app: &AppHandle, s: &Stats) {
    let Some(p) = stats_path(app) else { return };
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let v = json!({
        "day": s.day, "minutesMs": s.minutes_ms, "nudges": s.nudges, "visits": s.visits, "closes": s.closes,
    });
    let _ = std::fs::write(p, v.to_string());
}

fn load_stats(app: &AppHandle) -> Option<Stats> {
    let text = std::fs::read_to_string(stats_path(app)?).ok()?;
    let v: Value = serde_json::from_str(&text).ok()?;
    let ms = v["minutesMs"].as_array()?;
    let get = |i: usize| ms.get(i).and_then(Value::as_i64).unwrap_or(0).max(0);
    Some(Stats {
        day: v["day"].as_u64()? as u32,
        minutes_ms: [get(0), get(1), get(2)],
        nudges: v["nudges"].as_u64().unwrap_or(0) as u32,
        visits: v["visits"].as_u64().unwrap_or(0) as u32,
        closes: v["closes"].as_u64().unwrap_or(0) as u32,
    })
}

pub fn start(app: AppHandle) {
    let today = day_key();
    if let Some(s) = load_stats(&app).filter(|s| s.day == today) {
        tracker().lock().restore(s);
    }
    travel::start(app.clone());
    std::thread::Builder::new()
        .name("focus-monitor".into())
        .spawn(move || {
            let mut st = Loop {
                last: Sample::default(),
                was_enabled: false,
                was_paused: false,
                logged: None,
                saved: tracker().lock().stats.clone(),
                saved_at: mono_ms(),
                streak: None,
            };
            loop {
                let on = step(&app, &mut st);
                std::thread::sleep(Duration::from_millis(if on { POLL_ENABLED_MS } else { POLL_DISABLED_MS }));
            }
        })
        .ok();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn category_keys_round_trip() {
        for c in Category::ALL {
            assert_eq!(Category::from_key(c.key()), Some(c));
            assert_eq!(Category::ALL[c.idx()], c);
        }
        assert_eq!(Category::from_key("nope"), None);
    }

    #[test]
    fn config_reads_defaults_and_clamps_junk() {
        let d = store::defaults();
        let c = Config::from_settings(&d);
        assert!(!c.cfg.enabled, "Focus Guard is opt-in");
        assert!(!c.cfg.close_tab, "closing tabs is opt-in");
        assert_eq!(c.cfg.budget_min, [10, 30, 20]);
        assert_eq!(c.cfg.daily_total_min, 0);
        assert!(c.rules.len() >= 10);
        let c = Config::from_settings(&json!({"focus":{"enabled":true,"budgets":{"shortVideo":-5,"video":"x","games":99999},"dailyTotalMin":-1,"rules":"junk"}}));
        assert!(c.cfg.enabled);
        assert_eq!(c.cfg.budget_min, [1, 30, 480]);
        assert_eq!(c.cfg.daily_total_min, 0);
        assert!(c.rules.is_empty());
        let c = Config::from_settings(&json!({}));
        assert!(!c.cfg.enabled);
    }

    #[test]
    fn day_label_and_key() {
        assert_eq!(day_label(20261203), "2026-12-03");
        assert!(day_key() > 20240101);
    }

    #[test]
    fn heavy_typing_is_remembered_for_a_few_seconds() {
        TYPING_UNTIL.store(0, Ordering::Relaxed);
        note_input(2);
        assert!(!typing_now());
        note_input(HEAVY_KPS);
        assert!(typing_now());
    }

    #[test]
    fn foreground_is_redacted_in_debug_output() {
        let f = Fg { app: "chrome".into(), title: "secret".into(), url: "secret.example/x".into(), window: 1, pid: 2 };
        let s = format!("{f:?}");
        assert!(!s.contains("secret") && !s.contains("chrome"));
    }
}
