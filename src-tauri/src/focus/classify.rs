//! Pure rule matcher: (app name, window title, browser address) -> category. Nothing here stores or logs its inputs.
//!
//! Rule patterns (src/shared/focus.ts): case-insensitive substring; `a|b` = either; leading `^` anchors
//! the start, trailing `$` anchors the end. A rule's page part (`title` / `url`) matches when either pattern
//! matches. A rule with only page patterns applies to browsers (and to windows whose app name is unknown) so
//! a code editor titled "tiktok-clone" is not a short-video app.

use super::Category;
use serde_json::Value;

#[derive(Clone, Debug, PartialEq)]
pub struct Rule {
    pub category: Category,
    /// Lower-cased patterns; empty = "do not care".
    pub app: String,
    pub title: String,
    /// Address-bar pattern (only browsers on Windows report an address).
    pub url: String,
}

/// Parse `settings.focus.rules`; disabled, unknown-category and empty rules are dropped.
pub fn parse_rules(v: &Value) -> Vec<Rule> {
    let Some(list) = v.as_array() else { return Vec::new() };
    list.iter()
        .filter(|r| r["enabled"].as_bool().unwrap_or(true))
        .filter_map(|r| {
            let category = Category::from_key(r["category"].as_str()?)?;
            let app = r["app"].as_str().unwrap_or("").trim().to_lowercase();
            let title = r["title"].as_str().unwrap_or("").trim().to_lowercase();
            let url = r["url"].as_str().unwrap_or("").trim().to_lowercase();
            if app.is_empty() && title.is_empty() && url.is_empty() {
                return None;
            }
            Some(Rule { category, app, title, url })
        })
        .collect()
}

/// One pattern against an already lower-cased haystack. Empty pattern (or only empty alternatives) = no match.
pub fn pattern_matches(pattern: &str, hay: &str) -> bool {
    pattern.split('|').map(str::trim).filter(|p| !p.is_empty()).any(|p| {
        let (start, p) = match p.strip_prefix('^') {
            Some(rest) => (true, rest),
            None => (false, p),
        };
        let (end, p) = match p.strip_suffix('$') {
            Some(rest) => (true, rest),
            None => (false, p),
        };
        match (start, end) {
            (true, true) => hay == p,
            (true, false) => hay.starts_with(p),
            (false, true) => hay.ends_with(p),
            (false, false) => hay.contains(p),
        }
    })
}

/// First matching rule wins. `url` is the browser's address bar ("" when unknown).
pub fn classify(rules: &[Rule], app: &str, title: &str, url: &str) -> Option<Category> {
    let app = app.to_lowercase();
    let title = title.to_lowercase();
    let url = url.to_lowercase();
    let browser = app.is_empty() || is_browser(&app);
    rules
        .iter()
        .find(|r| {
            let app_ok = r.app.is_empty() || pattern_matches(&r.app, &app);
            let page_ok = (r.title.is_empty() && r.url.is_empty())
                || (!r.title.is_empty() && pattern_matches(&r.title, &title))
                || (!r.url.is_empty() && !url.is_empty() && pattern_matches(&r.url, &url));
            // page-only rules are for sites: they need a browser (or an unknown app name)
            let scope_ok = !r.app.is_empty() || browser;
            app_ok && page_ok && scope_ok
        })
        .map(|r| r.category)
}

/// Executable / bundle / WM_CLASS tokens of the browsers the close-tab shortcut may be sent to.
const BROWSER_TOKENS: &[&str] = &[
    "chrome", "chromium", "msedge", "edge", "edgemac", "firefox", "brave", "opera", "vivaldi", "arc", "safari", "zen",
    "thorium", "librewolf", "waterfox", "yandex", "thebrowser", "floorp", "palemoon", "iexplore",
];

/// Is this (lower-cased) app name a known web browser? Matches whole tokens so "search" is not "arc".
pub fn is_browser(app: &str) -> bool {
    app.to_lowercase()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .any(|tok| BROWSER_TOKENS.contains(&tok))
}

/// WM_CLASS property bytes ("instance\0Class\0") -> "instance class" (lower-cased).
pub fn wm_class_to_app(raw: &[u8]) -> String {
    raw.split(|b| *b == 0)
        .filter(|s| !s.is_empty())
        .map(|s| String::from_utf8_lossy(s).to_lowercase())
        .collect::<Vec<_>>()
        .join(" ")
}

/// File stem of an executable path, lower-cased, without `.exe` ("C:\\...\\Chrome.exe" -> "chrome").
pub fn exe_stem(path: &str) -> String {
    let name = path.rsplit(['\\', '/']).next().unwrap_or(path).to_lowercase();
    name.strip_suffix(".exe").unwrap_or(&name).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn rules() -> Vec<Rule> {
        // the shipped defaults, read from the generated defaults.json so TS and Rust cannot drift
        let d = crate::store::defaults();
        parse_rules(&d["focus"]["rules"])
    }

    fn cls(app: &str, title: &str) -> Option<Category> {
        classify(&rules(), app, title, "")
    }

    #[test]
    fn pattern_syntax() {
        assert!(pattern_matches("tiktok", "tiktok - make your day"));
        assert!(pattern_matches("a|tiktok", "x tiktok"));
        assert!(!pattern_matches("", "anything"));
        assert!(!pattern_matches("|", "anything"));
        assert!(pattern_matches("^home", "home / x"));
        assert!(!pattern_matches("^home", "my home"));
        assert!(pattern_matches("/ x$", "home / x"));
        assert!(!pattern_matches("/ x$", "home / xylophone"));
        assert!(pattern_matches("^exact$", "exact"));
        assert!(!pattern_matches("^exact$", "exactly"));
    }

    #[test]
    fn defaults_cover_the_spec_sites() {
        for (title, want) in [
            ("Cat video #shorts - YouTube", Category::ShortVideo),
            ("YouTube Shorts", Category::ShortVideo),
            ("TikTok - Make Your Day - Google Chrome", Category::ShortVideo),
            ("Instagram - Mozilla Firefox", Category::ShortVideo),
            ("Reels - Instagram", Category::ShortVideo),
            ("(2) Facebook", Category::ShortVideo),
            ("Home / X", Category::ShortVideo),
            ("(3) Home / Twitter", Category::ShortVideo),
            ("Post by someone on X: \"hello\"", Category::ShortVideo),
            ("r/rust - Reddit", Category::ShortVideo),
            ("Snapchat", Category::ShortVideo),
            ("How to cook rice - YouTube", Category::Video),
            ("YouTube", Category::Video),
            ("Stranger Things | Netflix", Category::Video),
            ("Prime Video: The Boys", Category::Video),
            ("Twitch", Category::Video),
            ("Play Chess Online - Chess.com", Category::Games),
            ("lichess.org • Free Online Chess", Category::Games),
        ] {
            assert_eq!(cls("chrome", title), Some(want), "{title}");
        }
        assert_eq!(cls("msedge", "Home / xylophone shop"), None);
        assert_eq!(cls("chrome", "pull request #12 - GitHub"), None);
        assert_eq!(cls("chrome", ""), None);
    }

    #[test]
    fn shorts_beats_plain_youtube_because_rules_are_ordered() {
        assert_eq!(cls("firefox", "Funny cat #shorts - YouTube"), Some(Category::ShortVideo));
        assert_eq!(cls("firefox", "Funny cat - YouTube"), Some(Category::Video));
    }

    #[test]
    fn shorts_are_found_by_address_when_the_title_says_nothing() {
        let r = rules();
        // a real Shorts tab title (no "shorts" in it): only the address tells
        let title = "Ranking Best Of Uncanny Strength (Pt.2) - YouTube";
        assert_eq!(classify(&r, "chrome", title, "youtube.com/shorts/TF8hwkjnQbM"), Some(Category::ShortVideo));
        assert_eq!(classify(&r, "msedge", title, "https://www.youtube.com/shorts/x"), Some(Category::ShortVideo));
        assert_eq!(classify(&r, "chrome", title, "youtube.com/watch?v=abc"), Some(Category::Video));
        assert_eq!(classify(&r, "chrome", title, ""), Some(Category::Video), "no address known: title rules still apply");
        assert_eq!(classify(&r, "chrome", "Instagram", "instagram.com/reels/abc"), Some(Category::ShortVideo));
        // an address never makes a non-browser match a page-only rule
        assert_eq!(classify(&r, "code", "notes", "youtube.com/shorts/x"), None);
    }

    #[test]
    fn url_only_rules_parse_and_match() {
        let r = parse_rules(&json!([{"id":"u","category":"games","app":"","title":"","url":"chess.com/play","enabled":true}]));
        assert_eq!(r.len(), 1);
        assert_eq!(classify(&r, "chrome", "Play", "chess.com/play/online"), Some(Category::Games));
        assert_eq!(classify(&r, "chrome", "Play", "chess.com/news"), None);
        assert_eq!(classify(&r, "chrome", "chess.com/play", ""), None, "url pattern is not tried on the title");
    }

    #[test]
    fn title_only_rules_need_a_browser() {
        assert_eq!(cls("code", "tiktok-clone - Visual Studio Code"), None);
        assert_eq!(cls("slack", "youtube link - Slack"), None);
        assert_eq!(cls("", "TikTok"), Some(Category::ShortVideo), "unknown app name (mac without Accessibility)");
        assert_eq!(cls("google-chrome google-chrome", "TikTok"), Some(Category::ShortVideo));
        assert_eq!(cls("com.apple.safari safari", "Netflix"), Some(Category::Video));
    }

    #[test]
    fn app_rules_match_desktop_apps_and_games() {
        assert_eq!(cls("steam", "Library"), Some(Category::Games));
        assert_eq!(cls("steamwebhelper", "Steam"), Some(Category::Games));
        assert_eq!(cls("valorant-win64-shipping", ""), Some(Category::Games));
        assert_eq!(cls("netflix", "Netflix"), Some(Category::Video));
        assert_eq!(cls("tiktok", ""), Some(Category::ShortVideo));
        assert_eq!(cls("explorer", "Documents"), None);
        assert_eq!(cls("code", "main.rs"), None);
    }

    #[test]
    fn disabled_empty_and_unknown_rules_are_dropped() {
        let v = json!([
            {"id":"a","category":"video","app":"","title":"foo","enabled":false},
            {"id":"b","category":"video","app":"","title":"","enabled":true},
            {"id":"c","category":"nonsense","app":"x","title":"","enabled":true},
            {"id":"d","category":"games","app":"  Doom ","title":"","enabled":true},
        ]);
        let r = parse_rules(&v);
        assert_eq!(r, vec![Rule { category: Category::Games, app: "doom".into(), title: String::new(), url: String::new() }]);
        assert!(parse_rules(&json!(null)).is_empty());
    }

    #[test]
    fn browsers_by_whole_token() {
        for b in [
            "chrome", "msedge", "firefox", "brave", "opera", "vivaldi", "arc", "google-chrome google-chrome",
            "com.google.chrome google chrome", "org.mozilla.firefox firefox", "com.apple.safari safari",
            "com.microsoft.edgemac microsoft edge", "company.thebrowser.browser arc", "navigator firefox",
            "microsoft-edge microsoft-edge", "zen",
        ] {
            assert!(is_browser(b), "{b}");
        }
        for n in ["search", "steam", "code", "explorer", "archive", "slack", "windowsterminal", ""] {
            assert!(!is_browser(n), "{n}");
        }
    }

    #[test]
    fn helpers() {
        assert_eq!(wm_class_to_app(b"navigator\0Firefox\0"), "navigator firefox");
        assert_eq!(wm_class_to_app(b""), "");
        assert_eq!(exe_stem(r"C:\Program Files\Google\Chrome\Application\chrome.exe"), "chrome");
        assert_eq!(exe_stem("/usr/bin/Firefox"), "firefox");
    }
}
