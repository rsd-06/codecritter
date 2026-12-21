//! Login-item registration. Release builds only (a debug build would register the dev exe).

use crate::store;
use tauri::AppHandle;
#[cfg(not(target_os = "linux"))]
use tauri_plugin_autostart::ManagerExt;

pub fn apply(app: &AppHandle, enabled: bool) {
    if cfg!(debug_assertions) {
        return;
    }
    #[cfg(target_os = "linux")]
    {
        let _ = app;
        crate::platform::linux::autostart::apply(enabled);
    }
    #[cfg(not(target_os = "linux"))]
    apply_plugin(app, enabled);
}

#[cfg(not(target_os = "linux"))]
fn apply_plugin(app: &AppHandle, enabled: bool) {
    let launch = app.autolaunch();
    let current = launch.is_enabled().unwrap_or(false);
    if current == enabled {
        return;
    }
    let r = if enabled { launch.enable() } else { launch.disable() };
    if let Err(e) = r {
        eprintln!("[autostart] {e}");
    }
}

/// Register at launch, and once more a little later: an update or an uninstall of another copy removes
/// the startup entry (the installers delete it), and that can land after this launch already checked.
pub fn init(app: &AppHandle) {
    let wanted = |app: &AppHandle| store::get_ptr(app, "/autostart").as_bool().unwrap_or(true);
    apply(app, wanted(app));
    let app = app.clone();
    let _ = std::thread::Builder::new().name("autostart-recheck".into()).spawn(move || {
        std::thread::sleep(RECHECK_AFTER);
        apply(&app, wanted(&app));
    });
}

const RECHECK_AFTER: std::time::Duration = std::time::Duration::from_secs(120);
