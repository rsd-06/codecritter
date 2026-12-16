//! Linux X11 (and XWayland clients): `_NET_ACTIVE_WINDOW` -> `_NET_WM_NAME` (fallback `WM_NAME`) + `WM_CLASS`,
//! window frame, and Ctrl+W through the XTEST extension. Titles / class names are returned in memory only.
//! Native Wayland windows are invisible to X11 (same limit as peek mode); there the active window is
//! not an X11 window and nothing matches.

use super::{classify, Fg};
use x11rb::{
    connection::Connection,
    protocol::{
        xproto::{AtomEnum, ConnectionExt, Window},
        xtest::ConnectionExt as _,
    },
    rust_connection::RustConnection,
};

type Conn = RustConnection;

fn atom(c: &Conn, name: &str) -> Option<u32> {
    Some(c.intern_atom(false, name.as_bytes()).ok()?.reply().ok()?.atom)
}

fn prop_bytes(c: &Conn, win: Window, prop: u32, ty: u32, max_words: u32) -> Option<Vec<u8>> {
    let r = c.get_property(false, win, prop, ty, 0, max_words).ok()?.reply().ok()?;
    (r.value_len > 0).then_some(r.value)
}

fn prop32(c: &Conn, win: Window, prop: u32, ty: AtomEnum, max: u32) -> Option<Vec<u32>> {
    let r = c.get_property(false, win, prop, ty, 0, max).ok()?.reply().ok()?;
    let v: Vec<u32> = r.value32()?.collect();
    Some(v)
}

fn active_window(c: &Conn, root: Window) -> Option<Window> {
    let v = prop32(c, root, atom(c, "_NET_ACTIVE_WINDOW")?, AtomEnum::WINDOW, 1)?;
    v.first().copied().filter(|w| *w != 0)
}

fn title_of(c: &Conn, win: Window) -> String {
    if let (Some(name), Some(utf8)) = (atom(c, "_NET_WM_NAME"), atom(c, "UTF8_STRING")) {
        if let Some(b) = prop_bytes(c, win, name, utf8, 256) {
            return String::from_utf8_lossy(&b).into_owned();
        }
    }
    prop_bytes(c, win, AtomEnum::WM_NAME.into(), AtomEnum::STRING.into(), 256)
        .map(|b| String::from_utf8_lossy(&b).into_owned())
        .unwrap_or_default()
}

pub fn foreground(_want_url: bool) -> Option<Fg> {
    let (c, screen) = RustConnection::connect(None).ok()?;
    let root = c.setup().roots.get(screen)?.root;
    let win = active_window(&c, root)?;
    let app = prop_bytes(&c, win, AtomEnum::WM_CLASS.into(), AtomEnum::STRING.into(), 64)
        .map(|b| classify::wm_class_to_app(&b))
        .unwrap_or_default();
    let pid = prop32(&c, win, atom(&c, "_NET_WM_PID")?, AtomEnum::CARDINAL, 1).and_then(|v| v.first().copied()).unwrap_or(0);
    Some(Fg { app, title: title_of(&c, win), url: String::new(), window: win as u64, pid })
}

/// Frame of the window including its title bar (client geometry + `_NET_FRAME_EXTENTS`), root coordinates.
pub fn window_rect(id: u64) -> Option<(i32, i32, i32, i32)> {
    let (c, screen) = RustConnection::connect(None).ok()?;
    let root = c.setup().roots.get(screen)?.root;
    let win = id as Window;
    let g = c.get_geometry(win).ok()?.reply().ok()?;
    let abs = c.translate_coordinates(win, root, 0, 0).ok()?.reply().ok()?;
    let ext = atom(&c, "_NET_FRAME_EXTENTS")
        .and_then(|a| prop32(&c, win, a, AtomEnum::CARDINAL, 4))
        .unwrap_or_default();
    let (left, right, top) = (
        ext.first().copied().unwrap_or(0) as i32,
        ext.get(1).copied().unwrap_or(0) as i32,
        ext.get(2).copied().unwrap_or(0) as i32,
    );
    let (x, y) = (abs.dst_x as i32, abs.dst_y as i32);
    Some((x - left, y - top, x + g.width as i32 + right, y + g.height as i32))
}

pub fn is_foreground(id: u64) -> bool {
    let Ok((c, screen)) = RustConnection::connect(None) else { return false };
    let Some(root) = c.setup().roots.get(screen).map(|s| s.root) else { return false };
    active_window(&c, root) == Some(id as Window)
}

/// Keycode that produces `keysym` in the current layout.
fn keycode_for(c: &Conn, keysym: u32) -> Option<u8> {
    let setup = c.setup();
    let (min, max) = (setup.min_keycode, setup.max_keycode);
    let map = c.get_keyboard_mapping(min, max - min + 1).ok()?.reply().ok()?;
    let per = map.keysyms_per_keycode as usize;
    if per == 0 {
        return None;
    }
    map.keysyms.chunks(per).position(|syms| syms.contains(&keysym)).map(|i| min + i as u8)
}

/// Ctrl+W through XTEST, only if the active window is still `id`.
pub fn send_close_tab(id: u64) -> bool {
    let Ok((c, screen)) = RustConnection::connect(None) else { return false };
    let Some(root) = c.setup().roots.get(screen).map(|s| s.root) else { return false };
    if active_window(&c, root) != Some(id as Window) {
        return false;
    }
    // XK_Control_L = 0xffe3, XK_w = 0x77
    let (Some(ctrl), Some(w)) = (keycode_for(&c, 0xffe3), keycode_for(&c, 0x77)) else { return false };
    const KEY_PRESS: u8 = 2;
    const KEY_RELEASE: u8 = 3;
    for (ty, code) in [(KEY_PRESS, ctrl), (KEY_PRESS, w), (KEY_RELEASE, w), (KEY_RELEASE, ctrl)] {
        if c.xtest_fake_input(ty, code, 0, root, 0, 0, 0).is_err() {
            return false;
        }
    }
    c.flush().is_ok()
}

pub fn caps() -> super::Caps {
    super::Caps { titles: true, can_close: true, platform: "linux" }
}
