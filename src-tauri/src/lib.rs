//! CodeCritter Tauri shell. `run()` owns the module wiring; T2 agents fill module bodies only.

use tauri::Manager;

mod autostart;
mod commands;
mod motion;
mod i18n;
mod state;
mod store;
mod tray;
mod updater;
mod winmgr;
mod shortcuts;
#[cfg(debug_assertions)]
mod selftest;

pub mod agents;
pub mod cursor;
pub mod focus;
pub mod input;
pub mod peek;
pub mod platform;
pub mod scheduler;
pub mod sync;

pub fn run() {
    #[cfg(target_os = "linux")]
    platform::linux::early_init();
    let mut builder = tauri::Builder::default();

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        // Second launch just opens the settings window. CRITTER_MULTI=1 (dev/testing only) skips this so a
        // test build can run next to an installed copy.
        if std::env::var_os("CRITTER_MULTI").is_none() {
            builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
                winmgr::open_settings(app);
            }));
        }
    }

    builder
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(state::AppState::default())
        .on_window_event(|window, event| {
            if window.label() == winmgr::OVERLAY {
                if let tauri::WindowEvent::ScaleFactorChanged { .. } = event {
                    winmgr::reclamp_overlay(window.app_handle());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::set_settings,
            commands::set_interactive,
            commands::drag_start,
            commands::drag_move,
            commands::drag_end,
            commands::takeover_end,
            commands::peek_end,
            commands::open_settings,
            commands::show_context_menu,
            commands::pomodoro_cmd,
            commands::pomodoro_state,
            commands::agent_status,
            commands::install_agent,
            commands::uninstall_agent,
            commands::test_event,
            commands::test_reminder,
            commands::export_settings,
            commands::import_settings,
            commands::open_external,
            commands::rebroadcast_settings,
            commands::check_update,
            commands::install_update,
            commands::update_status,
            commands::input_access,
            commands::open_input_access,
            commands::focus_today,
            commands::focus_action,
            commands::focus_pause,
            commands::focus_caps,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            store::init(&handle);
            winmgr::create_overlay(&handle)?;
            if let Err(e) = tray::create(&handle) {
                // Never abort startup over a missing tray (e.g. GNOME without the AppIndicator extension).
                eprintln!("[tray] could not create tray icon: {e}");
                #[cfg(target_os = "linux")]
                platform::linux::hints::tray_failed(&handle);
            }
            shortcuts::register(&handle);
            autostart::init(&handle);
            winmgr::watch_displays(handle.clone());
            #[cfg(debug_assertions)]
            selftest::maybe_start(handle.clone());

            platform::start(&handle);
            input::start(handle.clone());
            #[cfg(target_os = "linux")]
            platform::linux::hints::start(handle.clone());
            cursor::start(handle.clone());
            peek::start(handle.clone());
            agents::start(handle.clone());
            scheduler::start(handle.clone());
            updater::start(handle.clone());
            focus::start(handle.clone());
            sync::start(handle);
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building CodeCritter")
        .run(|_app, event| {
            // Tray app: closing the settings window must not quit.
            if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    api.prevent_exit();
                }
            }
        });
}
