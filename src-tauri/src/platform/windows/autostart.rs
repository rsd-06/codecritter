//! Start with Windows: one value under the current user's Run key, written by us rather than by
//! tauri-plugin-autostart. The plugin tried the machine-wide key first, wrote the path unquoted (it
//! contains a space under Program Files) and dropped every error, and on some launches the entry never
//! appeared. A per-user setting belongs to the per-user key only.

use windows_registry::{Key, CURRENT_USER};

pub const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
pub const VALUE_NAME: &str = "CodeCritter";

/// The Run command for `exe`: always quoted, so a path with spaces is one argument.
pub fn run_command(exe: &str) -> String {
    format!("\"{exe}\"")
}

/// Makes `key_path\VALUE_NAME` match `enabled`. Idempotent: rewrites only a missing or different value
/// (an install moved to another folder), deletes only an existing one.
pub fn apply_at(root: &Key, key_path: &str, enabled: bool, exe: &str) -> windows_registry::Result<()> {
    let key = root.create(key_path)?;
    let want = run_command(exe);
    if enabled {
        if key.get_string(VALUE_NAME).ok().as_deref() != Some(want.as_str()) {
            key.set_string(VALUE_NAME, &want)?;
        }
    } else if key.get_string(VALUE_NAME).is_ok() {
        key.remove_value(VALUE_NAME)?;
    }
    Ok(())
}

pub fn apply(enabled: bool) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    apply_at(CURRENT_USER, RUN_KEY, enabled, &exe.display().to_string()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    const TEST_KEY: &str = r"Software\CodeCritterTest\AutostartRun";

    fn value() -> Option<String> {
        CURRENT_USER.open(TEST_KEY).and_then(|k| k.get_string(VALUE_NAME)).ok()
    }

    #[test]
    fn enable_writes_a_quoted_path_repairs_a_stale_one_and_disable_removes_it() {
        let _ = CURRENT_USER.remove_tree(r"Software\CodeCritterTest");
        let exe = r"C:\Program Files\CodeCritter\codecritter.exe";

        apply_at(CURRENT_USER, TEST_KEY, true, exe).unwrap();
        assert_eq!(value().as_deref(), Some(r#""C:\Program Files\CodeCritter\codecritter.exe""#));

        CURRENT_USER.create(TEST_KEY).unwrap().set_string(VALUE_NAME, r"C:\old\codecritter.exe ").unwrap();
        apply_at(CURRENT_USER, TEST_KEY, true, exe).unwrap();
        assert_eq!(value().as_deref(), Some(r#""C:\Program Files\CodeCritter\codecritter.exe""#), "stale path is rewritten");

        apply_at(CURRENT_USER, TEST_KEY, false, exe).unwrap();
        assert_eq!(value(), None);
        apply_at(CURRENT_USER, TEST_KEY, false, exe).unwrap();

        let _ = CURRENT_USER.remove_tree(r"Software\CodeCritterTest");
    }
}
