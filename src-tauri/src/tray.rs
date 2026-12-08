//! System tray + the shared menu (tray and overlay right-click use the same builder).

use crate::{i18n::tr, peek, scheduler, state, store, updater, winmgr};
use serde_json::json;
use tauri::{
    image::Image,
    menu::{CheckMenuItem, Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu},
    tray::{TrayIcon, TrayIconBuilder, TrayIconEvent},
    AppHandle, Wry,
};

const TRAY_ID: &str = "main";

fn icon_bytes(character: &str) -> &'static [u8] {
    macro_rules! icons {
        ($c:literal) => {{
            #[cfg(target_os = "macos")]
            {
                include_bytes!(concat!("../../resources/tray/", $c, "Template.png")).as_slice()
            }
            #[cfg(target_os = "windows")]
            {
                include_bytes!(concat!("../../resources/tray/", $c, "-16@2x.png")).as_slice()
            }
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            {
                include_bytes!(concat!("../../resources/tray/", $c, "-32.png")).as_slice()
            }
        }};
    }
    match character {
        "yoda" => icons!("yoda"),
        "cat" => icons!("cat"),
        "dog" => icons!("dog"),
        _ => icons!("stitch"),
    }
}

/// Character ids and their menu labels (tray order = settings picker order).
pub const CHARACTERS: [(&str, &str); 4] = [("stitch", "Stitch"), ("yoda", "Yoda"), ("cat", "Cat"), ("dog", "Dog")];

fn icon_for(app: &AppHandle) -> Option<Image<'static>> {
    let c = store::get_ptr(app, "/character");
    Image::from_bytes(icon_bytes(c.as_str().unwrap_or("stitch"))).ok()
}

/// Same entries as the Electron tray. Item ids are handled in `on_menu_event`.
pub fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let character = store::get_ptr(app, "/character");
    let character = character.as_str().unwrap_or("stitch");
    let muted = !store::get_ptr(app, "/sound/enabled").as_bool().unwrap_or(true);

    let mut chars = Vec::with_capacity(CHARACTERS.len());
    for (id, label) in CHARACTERS {
        // Stitch / Yoda are proper names; Cat and Dog are plain words and come from the catalog.
        let label = match id {
            "cat" => tr(app, "tray.cat"),
            "dog" => tr(app, "tray.dog"),
            _ => label.to_string(),
        };
        chars.push(CheckMenuItem::with_id(app, format!("char:{id}"), label, true, character == id, None::<&str>)?);
    }
    let char_refs: Vec<&dyn tauri::menu::IsMenuItem<Wry>> =
        chars.iter().map(|c| c as &dyn tauri::menu::IsMenuItem<Wry>).collect();
    let char_menu = Submenu::with_items(app, tr(app, "tray.character"), true, &char_refs)?;
    let pomodoro = Submenu::with_items(
        app,
        "Pomodoro",
        true,
        &[
            &MenuItem::with_id(app, "pomo:start", tr(app, "tray.start"), true, None::<&str>)?,
            &MenuItem::with_id(app, "pomo:pause", tr(app, "tray.pause"), true, None::<&str>)?,
            &MenuItem::with_id(app, "pomo:resume", tr(app, "tray.resume"), true, None::<&str>)?,
            &MenuItem::with_id(app, "pomo:skip", tr(app, "tray.skip"), true, None::<&str>)?,
            &MenuItem::with_id(app, "pomo:stop", tr(app, "tray.stop"), true, None::<&str>)?,
        ],
    )?;
    let stretch = MenuItem::with_id(app, "stretch", tr(app, "tray.stretchNow"), true, None::<&str>)?;
    let peek_i = CheckMenuItem::with_id(app, "peek", tr(app, "tray.peek"), true, state::is_peeking(app), None::<&str>)?;
    let pause = CheckMenuItem::with_id(app, "pause", tr(app, "tray.pauseReactions"), true, state::is_paused(app), None::<&str>)?;
    let mute = CheckMenuItem::with_id(app, "mute", tr(app, "tray.mute"), true, muted, None::<&str>)?;
    let focus_on = store::get_ptr(app, "/focus/enabled").as_bool().unwrap_or(false);
    let focus_pause = CheckMenuItem::with_id(
        app,
        "focus-pause",
        tr(app, "tray.focusPause"),
        focus_on,
        crate::focus::is_paused(),
        None::<&str>,
    )?;
    let hide = MenuItem::with_id(app, "hide", tr(app, "tray.hide"), true, None::<&str>)?;
    let settings = MenuItem::with_id(app, "settings", tr(app, "tray.settings"), true, None::<&str>)?;
    let update = MenuItem::with_id(app, "update", tr(app, "tray.update"), true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", tr(app, "tray.quit"), true, None::<&str>)?;
    let sep = || PredefinedMenuItem::separator(app);
    let (s1, s2) = (sep()?, sep()?);
    Menu::with_items(
        app,
        &[&char_menu, &s1, &pomodoro, &stretch, &peek_i, &pause, &focus_pause, &mute, &hide, &s2, &settings, &update, &quit],
    )
}

fn on_menu_event(app: &AppHandle, event: MenuEvent) {
    handle_menu_id(app, event.id().as_ref());
}

/// Executes a tray / context-menu item by id (also driven by the debug self-test).
pub fn handle_menu_id(app: &AppHandle, id: &str) {
    match id {
        id if id.starts_with("char:") => {
            let c = &id["char:".len()..];
            if CHARACTERS.iter().any(|(k, _)| *k == c) {
                drop(store::update(app, json!({ "character": c })));
            }
        }
        id if id.starts_with("pomo:") => {
            scheduler::pomodoro_cmd(app, &id["pomo:".len()..]);
        }
        "stretch" => scheduler::stretch_now(app),
        "peek" => peek::set_peek(app, !state::is_peeking(app)),
        "pause" => state::set_paused(app, !state::is_paused(app)),
        "mute" => {
            let on = store::get_ptr(app, "/sound/enabled").as_bool().unwrap_or(true);
            store::update(app, json!({ "sound": { "enabled": !on } }));
        }
        "focus-pause" => crate::focus::toggle_pause(app),
        "hide" => winmgr::toggle_companion_visible(app),
        "settings" => winmgr::open_settings(app),
        "update" => updater::tray_check(app),
        "quit" => {
            if !updater::install_on_quit(app) {
                app.exit(0);
            }
        }
        _ => {}
    }
}

/// Rebuild the tray menu and icon (call after any state the menu shows has changed).
pub fn refresh(app: &AppHandle) {
    let Some(tray) = app.tray_by_id(TRAY_ID) else { return };
    if let Ok(menu) = build_menu(app) {
        let _ = tray.set_menu(Some(menu));
    }
    if let Some(img) = icon_for(app) {
        let _ = tray.set_icon(Some(img));
        #[cfg(target_os = "macos")]
        let _ = tray.set_icon_as_template(true);
    }
}

/// Native popup for the overlay's right-click (`show_context_menu` command).
pub fn popup_menu(app: &AppHandle) {
    if let (Some(w), Ok(menu)) = (winmgr::overlay(app), build_menu(app)) {
        let _ = w.popup_menu(&menu);
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<TrayIcon> {
    app.on_menu_event(on_menu_event);
    let mut b = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("CodeCritter")
        .menu(&build_menu(app)?)
        // macOS menu-bar items open their menu on a plain click; Windows/Linux keep right-click only.
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::DoubleClick { .. } = event {
                winmgr::open_settings(tray.app_handle());
            }
        });
    if let Some(img) = icon_for(app) {
        b = b.icon(img);
    }
    #[cfg(target_os = "macos")]
    {
        b = b.icon_as_template(true);
    }
    b.build(app)
}
