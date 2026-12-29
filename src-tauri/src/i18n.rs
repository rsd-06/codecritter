//! Tray / context-menu labels in the user's language.
//!
//! The shell builds its native menu before any webview exists, so the labels cannot come from the renderer.
//! Instead the renderer's own catalogs (`src/renderer/i18n/locales/*.json`, flat `"dotted.key": "text"`)
//! are embedded with `include_str!` and only the `tray.*` keys are read here. The language is the `language`
//! setting: `"system"` (follow the OS) or a shipped locale code. Resolution mirrors
//! `src/renderer/i18n/translate.ts` (`matchLocale` / `resolveLocale`); both have tests for the same cases.
//! A missing key falls back to English, then to the key itself.

use crate::store;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::OnceLock;
use tauri::AppHandle;

/// (locale code, JSON text). Keep in sync with `LOCALE_CODES` in `src/renderer/i18n/catalog.ts`
/// (a unit test checks this list against the files on disk).
const CATALOGS: &[(&str, &str)] = &[
    ("en", include_str!("../../src/renderer/i18n/locales/en.json")),
    ("hi", include_str!("../../src/renderer/i18n/locales/hi.json")),
    ("ta", include_str!("../../src/renderer/i18n/locales/ta.json")),
    ("es", include_str!("../../src/renderer/i18n/locales/es.json")),
    ("de", include_str!("../../src/renderer/i18n/locales/de.json")),
    ("fr", include_str!("../../src/renderer/i18n/locales/fr.json")),
    ("ja", include_str!("../../src/renderer/i18n/locales/ja.json")),
    ("pt-BR", include_str!("../../src/renderer/i18n/locales/pt-BR.json")),
    ("zh-CN", include_str!("../../src/renderer/i18n/locales/zh-CN.json")),
    ("zh-TW", include_str!("../../src/renderer/i18n/locales/zh-TW.json")),
];

pub const SYSTEM: &str = "system";

/// True for a shipped locale code (exact, case-sensitive: this is what the settings file stores).
pub fn is_supported(code: &str) -> bool {
    CATALOGS.iter().any(|(c, _)| *c == code)
}

/// Map one BCP-47 / POSIX locale tag to a shipped locale.
/// Chain: exact -> pt* -> pt-BR, zh / zh-Hans / zh-SG -> zh-CN (zh-HK / zh-MO / zh-Hant -> zh-TW) -> same base language.
pub fn match_locale(tag: &str) -> Option<&'static str> {
    let mut t = tag.trim().replace('_', "-");
    if let Some(i) = t.find('.') {
        t.truncate(i); // de_DE.UTF-8
    }
    if let Some(i) = t.find('@') {
        t.truncate(i); // sr@latin
    }
    let lower = t.to_ascii_lowercase();
    if lower.is_empty() {
        return None;
    }
    if let Some(c) = CATALOGS.iter().map(|(c, _)| *c).find(|c| c.eq_ignore_ascii_case(&lower)) {
        return Some(c);
    }
    let mut parts = lower.split('-');
    let base = parts.next().unwrap_or("");
    match base {
        "zh" => {
            let traditional = parts.any(|p| matches!(p, "tw" | "hk" | "mo" | "hant"));
            return Some(if traditional { "zh-TW" } else { "zh-CN" });
        }
        "pt" => return Some("pt-BR"),
        _ => {}
    }
    CATALOGS.iter().map(|(c, _)| *c).find(|c| c.eq_ignore_ascii_case(base))
}

/// Resolve the `language` setting against the OS language list (most preferred first). Always returns a locale.
pub fn resolve(pref: &str, system: &[String]) -> &'static str {
    if pref != SYSTEM {
        if let Some(c) = CATALOGS.iter().map(|(c, _)| *c).find(|c| *c == pref) {
            return c;
        }
    }
    system.iter().find_map(|t| match_locale(t)).unwrap_or("en")
}

/// Parsed `tray.*` messages per locale, built once.
fn tables() -> &'static HashMap<&'static str, HashMap<String, String>> {
    static T: OnceLock<HashMap<&'static str, HashMap<String, String>>> = OnceLock::new();
    T.get_or_init(|| {
        CATALOGS
            .iter()
            .map(|(code, text)| {
                let v: Value = serde_json::from_str(text).unwrap_or(Value::Null);
                let map: HashMap<String, String> = v
                    .as_object()
                    .map(|o| {
                        o.iter()
                            .filter(|(k, _)| k.starts_with("tray."))
                            .filter_map(|(k, v)| v.as_str().map(|s| (k.clone(), s.to_string())))
                            .collect()
                    })
                    .unwrap_or_default();
                (*code, map)
            })
            .collect()
    })
}

/// Look `key` up in `locale`, then English, then fall back to the key.
pub fn lookup(locale: &str, key: &str) -> String {
    let t = tables();
    t.get(locale)
        .and_then(|m| m.get(key))
        .or_else(|| t.get("en").and_then(|m| m.get(key)))
        .cloned()
        .unwrap_or_else(|| key.to_string())
}

/// Locale to use right now, from the stored `language` setting.
pub fn current(app: &AppHandle) -> &'static str {
    let pref = store::get_ptr(app, "/language");
    let pref = pref.as_str().unwrap_or(SYSTEM);
    let system: Vec<String> = if pref == SYSTEM || !is_supported(pref) {
        sys_locale::get_locales().collect()
    } else {
        Vec::new()
    };
    resolve(pref, &system)
}

/// Translated tray label, e.g. `tr(app, "tray.quit")`.
pub fn tr(app: &AppHandle, key: &str) -> String {
    lookup(current(app), key)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    #[test]
    fn registered_locales_match_the_files_on_disk() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/renderer/i18n/locales");
        let mut files: Vec<String> = std::fs::read_dir(dir)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter_map(|e| e.file_name().to_str().map(String::from))
            .filter_map(|n| n.strip_suffix(".json").map(String::from))
            .collect();
        files.sort();
        let mut reg: Vec<String> = CATALOGS.iter().map(|(c, _)| c.to_string()).collect();
        reg.sort();
        assert_eq!(files, reg);
    }

    #[test]
    fn every_catalog_is_valid_json_with_all_tray_keys_of_en() {
        let en: Vec<&String> = tables()["en"].keys().collect();
        assert!(en.len() >= 13);
        for (code, text) in CATALOGS {
            assert!(serde_json::from_str::<Value>(text).is_ok(), "{code} is not valid JSON");
            for k in &en {
                assert!(tables()[code].contains_key(k.as_str()), "{code} lacks {k}");
            }
        }
    }

    #[test]
    fn lookup_translates_and_falls_back() {
        assert_eq!(lookup("en", "tray.quit"), "Quit CodeCritter");
        assert_eq!(lookup("fr", "tray.quit"), "Quitter CodeCritter");
        assert_eq!(lookup("ja", "tray.settings"), "設定\u{2026}");
        assert_eq!(lookup("xx", "tray.quit"), "Quit CodeCritter"); // unknown locale -> English
        assert_eq!(lookup("de", "tray.nope"), "tray.nope"); // unknown key -> the key
    }

    #[test]
    fn resolve_explicit_and_system() {
        assert_eq!(resolve("de", &s(&["fr-FR"])), "de");
        assert_eq!(resolve("pt-BR", &[]), "pt-BR");
        assert_eq!(resolve("system", &s(&["es-MX", "en"])), "es");
        assert_eq!(resolve("system", &s(&["xx-YY", "ja-JP"])), "ja");
        assert_eq!(resolve("system", &[]), "en");
        assert_eq!(resolve("klingon", &s(&["fr"])), "fr"); // unknown explicit code behaves like system
        assert_eq!(resolve("", &[]), "en");
    }

    #[test]
    fn portuguese_and_chinese_fallback_chain() {
        for t in ["pt", "pt-PT", "pt_BR", "PT-br", "pt-AO"] {
            assert_eq!(match_locale(t), Some("pt-BR"), "{t}");
        }
        for t in ["zh", "zh-CN", "zh-Hans", "zh-Hans-CN", "zh-SG"] {
            assert_eq!(match_locale(t), Some("zh-CN"), "{t}");
        }
        for t in ["zh-TW", "zh-HK", "zh-MO", "zh-Hant", "zh-Hant-TW"] {
            assert_eq!(match_locale(t), Some("zh-TW"), "{t}");
        }
        assert_eq!(resolve("system", &s(&["zh-HK"])), "zh-TW");
        assert_eq!(resolve("system", &s(&["ko", "ja"])), "ja");
        assert_eq!(match_locale("de_DE.UTF-8"), Some("de"));
        assert_eq!(match_locale(""), None);
    }
}
