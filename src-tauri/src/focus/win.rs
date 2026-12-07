//! Windows: foreground window title + process image name, window frame, Ctrl+W.
//! Titles / names are returned to the caller in memory only; nothing here stores or logs them.

use super::{classify, Fg};
use std::ffi::c_void;
use windows::Win32::Foundation::{CloseHandle, HWND, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetForegroundWindow, GetWindowRect, GetWindowTextLengthW, GetWindowTextW, GetWindowThreadProcessId, IsIconic,
    IsWindow,
};
use windows::core::PWSTR;

fn hwnd(id: u64) -> HWND {
    HWND(id as usize as *mut c_void)
}

fn title_of(h: HWND) -> String {
    // SAFETY: plain Win32 text queries on a window handle with a correctly sized buffer.
    unsafe {
        let len = GetWindowTextLengthW(h);
        if len <= 0 {
            return String::new();
        }
        let mut buf = vec![0u16; len as usize + 1];
        let n = GetWindowTextW(h, &mut buf).max(0) as usize;
        String::from_utf16_lossy(&buf[..n.min(buf.len())])
    }
}

fn process_name(pid: u32) -> String {
    // SAFETY: OpenProcess with a limited-query right; the handle is closed on every path and the buffer
    // length passed to QueryFullProcessImageNameW is the buffer's real length in UTF-16 units.
    unsafe {
        let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else { return String::new() };
        let mut buf = [0u16; 520];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(h, PROCESS_NAME_WIN32, PWSTR(buf.as_mut_ptr()), &mut len).is_ok();
        let _ = CloseHandle(h);
        if !ok {
            return String::new();
        }
        classify::exe_stem(&String::from_utf16_lossy(&buf[..(len as usize).min(buf.len())]))
    }
}

pub fn foreground() -> Option<Fg> {
    // SAFETY: GetForegroundWindow / GetWindowThreadProcessId take no pointers we do not own.
    unsafe {
        let h = GetForegroundWindow();
        if h.0.is_null() {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, Some(&mut pid));
        Some(Fg { app: process_name(pid), title: title_of(h), window: h.0 as usize as u64, pid })
    }
}

/// Visible frame of the window (the DWM bounds exclude the invisible resize borders), physical px.
pub fn window_rect(id: u64) -> Option<(i32, i32, i32, i32)> {
    let h = hwnd(id);
    // SAFETY: IsWindow / IsIconic validate the handle; the RECT out-parameters are correctly sized locals.
    unsafe {
        if !IsWindow(Some(h)).as_bool() || IsIconic(h).as_bool() {
            return None;
        }
        let mut r = RECT::default();
        let dwm = DwmGetWindowAttribute(
            h,
            DWMWA_EXTENDED_FRAME_BOUNDS,
            &mut r as *mut RECT as *mut c_void,
            std::mem::size_of::<RECT>() as u32,
        )
        .is_ok();
        if !dwm && GetWindowRect(h, &mut r).is_err() {
            return None;
        }
        Some((r.left, r.top, r.right, r.bottom))
    }
}

/// Is `id` still the foreground window?
pub fn is_foreground(id: u64) -> bool {
    // SAFETY: no arguments.
    unsafe { GetForegroundWindow() == hwnd(id) }
}

fn key(vk: VIRTUAL_KEY, up: bool) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                wScan: 0,
                dwFlags: if up { KEYEVENTF_KEYUP } else { KEYBD_EVENT_FLAGS(0) },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

/// Ctrl+W to the foreground window, only if it is still `id`. Returns whether the keys were sent.
pub fn send_close_tab(id: u64) -> bool {
    if !is_foreground(id) {
        return false;
    }
    let w = VIRTUAL_KEY(0x57); // 'W'
    let inputs = [key(VK_CONTROL, false), key(w, false), key(w, true), key(VK_CONTROL, true)];
    // SAFETY: `inputs` is a valid array of INPUT structs and the size argument is size_of::<INPUT>().
    let sent = unsafe { SendInput(&inputs, std::mem::size_of::<INPUT>() as i32) };
    sent as usize == inputs.len()
}

/// Windows lets any process read titles; nothing to grant.
pub fn caps() -> super::Caps {
    super::Caps { titles: true, can_close: true, platform: "windows" }
}
