//! Login-item registration. Release builds only (a debug build would register the dev exe).

use crate::store;
use tauri::AppHandle;
#[cfg(target_os = "macos")]
use tauri_plugin_autostart::ManagerExt;

pub fn apply(app: &AppHandle, enabled: bool) {
    if cfg!(debug_assertions) {
        return;
    }
    #[cfg(target_os = "linux")]
    let r: Result<(), String> = {
        crate::platform::linux::autostart::apply(enabled);
        Ok(())
    };
    #[cfg(windows)]
    let r = crate::platform::windows::autostart::apply(enabled);
    #[cfg(target_os = "macos")]
    let r = apply_plugin(app, enabled);
    if let Err(e) = r {
        report(app, &e);
    }
}

/// The app has no console, so a failure would otherwise vanish: keep the last ones in a small log file.
fn report(app: &AppHandle, err: &str) {
    eprintln!("[autostart] {err}");
    use tauri::Manager;
    let Ok(dir) = app.path().app_local_data_dir() else { return };
    let _ = std::fs::create_dir_all(&dir);
    let p = dir.join("autostart.log");
    if std::fs::metadata(&p).map(|m| m.len() > 16 * 1024).unwrap_or(false) {
        let _ = std::fs::remove_file(&p);
    }
    let line = format!("{} {err}\n", chrono::Local::now().format("%Y-%m-%d %H:%M:%S"));
    use std::io::Write;
    if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(p) {
        let _ = f.write_all(line.as_bytes());
    }
}

#[cfg(target_os = "macos")]
fn apply_plugin(app: &AppHandle, enabled: bool) -> Result<(), String> {
    let launch = app.autolaunch();
    if launch.is_enabled().unwrap_or(false) == enabled {
        return Ok(());
    }
    let r = if enabled { launch.enable() } else { launch.disable() };
    r.map_err(|e| e.to_string())
}

/// Register at launch, again after two minutes, then hourly. Installers and other copies' uninstallers
/// can remove the entry while this one runs; every pass is a no-op when the entry is already right.
pub fn init(app: &AppHandle) {
    let wanted = |app: &AppHandle| store::get_ptr(app, "/autostart").as_bool().unwrap_or(true);
    apply(app, wanted(app));
    let app = app.clone();
    let _ = std::thread::Builder::new().name("autostart-recheck".into()).spawn(move || {
        std::thread::sleep(RECHECK_AFTER);
        loop {
            apply(&app, wanted(&app));
            std::thread::sleep(RECHECK_EVERY);
        }
    });
}

const RECHECK_AFTER: std::time::Duration = std::time::Duration::from_secs(120);
const RECHECK_EVERY: std::time::Duration = std::time::Duration::from_secs(3600);
