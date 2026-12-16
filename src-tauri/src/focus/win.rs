//! Windows: foreground window title + process image name (+ a browser's address bar through UI Automation),
//! window frame, Ctrl+W. Titles / names / addresses are returned to the caller in memory only; nothing here
//! stores or logs them.

use super::{classify, Fg};
use std::cell::RefCell;
use std::ffi::c_void;
use windows::core::BOOL;
use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM, RECT};
use windows::Win32::System::Com::{CoCreateInstance, CoInitializeEx, CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED};
use windows::Win32::UI::Accessibility::{
    CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationValuePattern, UIA_ComboBoxControlTypeId,
    UIA_DocumentControlTypeId, UIA_EditControlTypeId, UIA_ValuePatternId,
};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_CONTROL,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumChildWindows, GetForegroundWindow, GetWindowRect, GetWindowTextLengthW, GetWindowTextW,
    GetWindowThreadProcessId, IsIconic, IsWindow,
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

/// Store / UWP apps (Netflix, Prime Video, ...) draw inside a frame window owned by ApplicationFrameHost:
/// the real app is the process of a child window with a different pid.
fn hosted_app_pid(h: HWND, host_pid: u32) -> Option<u32> {
    unsafe extern "system" fn visit(child: HWND, lp: LPARAM) -> BOOL {
        // SAFETY: lp is the address of the (host, found) pair below, alive for the whole enumeration.
        let data = unsafe { &mut *(lp.0 as *mut (u32, u32)) };
        let mut pid = 0u32;
        // SAFETY: plain query on a window handle the enumeration gave us.
        unsafe { GetWindowThreadProcessId(child, Some(&mut pid)) };
        if pid != 0 && pid != data.0 {
            data.1 = pid;
            return BOOL(0); // stop
        }
        BOOL(1)
    }
    let mut data = (host_pid, 0u32);
    // SAFETY: the callback only touches `data` through the LPARAM, synchronously, during this call.
    unsafe {
        let _ = EnumChildWindows(Some(h), Some(visit), LPARAM(&mut data as *mut (u32, u32) as isize));
    }
    (data.1 != 0).then_some(data.1)
}

/* ---- browser address bar (UI Automation) ---- */

thread_local! {
    static UIA: RefCell<Option<IUIAutomation>> = const { RefCell::new(None) };
    /// The address-bar element found for a browser window (searching the tree is the slow part); `None` with a
    /// retry time = this window has no address bar we can read (installed web apps), do not search again yet.
    static BAR: RefCell<Option<(u64, Option<Bar>, std::time::Instant)>> = const { RefCell::new(None) };
}

/// Upper bound on UI elements visited while looking for the address bar (the browser chrome is small; the
/// web page itself is never walked).
const BAR_SEARCH_MAX: usize = 800;

fn automation() -> Option<IUIAutomation> {
    UIA.with(|cell| {
        let mut slot = cell.borrow_mut();
        if slot.is_none() {
            // SAFETY: COM is initialised once on this (Focus Guard) thread before creating the UIA client.
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
                *slot = CoCreateInstance::<_, IUIAutomation>(&CUIAutomation, None, CLSCTX_INPROC_SERVER).ok();
            }
        }
        slot.clone()
    })
}

fn edit_value(el: &IUIAutomationElement) -> Option<String> {
    // SAFETY: COM calls on a live element; BSTR is owned and freed by its Drop.
    unsafe {
        let vp = el.GetCurrentPatternAs::<IUIAutomationValuePattern>(UIA_ValuePatternId).ok()?;
        Some(vp.CurrentValue().ok()?.to_string())
    }
}

/// Does an address-bar value look like a web address ("youtube.com/shorts/x", "https://...")? Filters out
/// search boxes and empty placeholders.
pub fn looks_like_address(v: &str) -> bool {
    let v = v.trim();
    if v.is_empty() || v.contains(char::is_whitespace) {
        return false;
    }
    if v.contains("://") {
        return true;
    }
    // "host.tld/..." : at least two non-empty dot-separated labels before any path or port
    let host = v.split(['/', '?', '#']).next().unwrap_or("");
    let host = host.split(':').next().unwrap_or("");
    let labels: Vec<&str> = host.split('.').collect();
    labels.len() >= 2 && labels.iter().all(|l| !l.is_empty() && l.chars().all(|c| c.is_alphanumeric() || c == '-'))
}

/// Retry a window with no readable address bar after this long.
const NO_BAR_RETRY: std::time::Duration = std::time::Duration::from_secs(30);

/// Where a browser window shows its address.
#[derive(Clone)]
enum Bar {
    /// An address field whose value is the address (Chromium omnibox; Firefox URL bar as a fallback).
    Field(IUIAutomationElement),
    /// Firefox / Zen: the element holding every tab's page; the page on screen carries the full address as
    /// its value (their URL bar may show only the domain).
    Tabs(IUIAutomationElement),
}

/// Lowest common ancestor of two elements (walking parents of `b` until one is an ancestor of `a`).
unsafe fn common_ancestor(
    uia: &IUIAutomation,
    walker: &windows::Win32::UI::Accessibility::IUIAutomationTreeWalker,
    a: &IUIAutomationElement,
    b: &IUIAutomationElement,
) -> Option<IUIAutomationElement> {
    // SAFETY (whole fn): COM calls on live elements; failures end the walk.
    let mut chain = Vec::new();
    let mut cur = unsafe { walker.GetParentElement(a) }.ok();
    while let Some(c) = cur {
        cur = unsafe { walker.GetParentElement(&c) }.ok();
        chain.push(c);
    }
    let mut cur = unsafe { walker.GetParentElement(b) }.ok();
    while let Some(c) = cur {
        if chain.iter().any(|x| unsafe { uia.CompareElements(x, &c) }.is_ok_and(|same| same.as_bool())) {
            return Some(c);
        }
        cur = unsafe { walker.GetParentElement(&c) }.ok();
    }
    None
}

/// Breadth-first over the browser's UI for its address: the first Edit whose value looks like an address
/// (Chromium omnibox) wins; else the tab pages (Firefox / Zen; their subtrees are never entered); else the
/// first such ComboBox (a Firefox URL bar).
fn find_bar(uia: &IUIAutomation, h: HWND) -> Option<Bar> {
    // SAFETY: COM calls on elements owned by this function; failures end the search.
    unsafe {
        let root = uia.ElementFromHandle(h).ok()?;
        let walker = uia.ControlViewWalker().ok()?;
        let mut queue = std::collections::VecDeque::from([root]);
        let mut seen = 0usize;
        let mut combo: Option<IUIAutomationElement> = None;
        let mut docs: Vec<IUIAutomationElement> = Vec::new();
        while let Some(el) = queue.pop_front() {
            seen += 1;
            if seen > BAR_SEARCH_MAX {
                break;
            }
            let ty = el.CurrentControlType().unwrap_or_default();
            if ty == UIA_DocumentControlTypeId && seen > 1 {
                if docs.len() < 2 && edit_value(&el).is_some_and(|v| looks_like_address(&v)) {
                    docs.push(el);
                }
                continue; // never walk into a page
            }
            let is_edit = ty == UIA_EditControlTypeId;
            if (is_edit || (ty == UIA_ComboBoxControlTypeId && combo.is_none()))
                && edit_value(&el).is_some_and(|v| looks_like_address(&v))
            {
                if is_edit {
                    return Some(Bar::Field(el));
                }
                combo = Some(el.clone());
            }
            let mut child = walker.GetFirstChildElement(&el).ok();
            while let Some(c) = child {
                child = walker.GetNextSiblingElement(&c).ok();
                queue.push_back(c);
            }
        }
        let tabs = match docs.as_slice() {
            [a, b, ..] => common_ancestor(uia, &walker, a, b),
            // one tab: its panel's container (a page sits two panels below the tab deck in Gecko)
            [a] => walker
                .GetParentElement(a)
                .and_then(|p| walker.GetParentElement(&p))
                .and_then(|p| walker.GetParentElement(&p))
                .ok(),
            [] => None,
        };
        tabs.map(Bar::Tabs).or(combo.map(Bar::Field))
    }
}

/// The address of the tab page that is on screen under `deck` (never a background tab).
fn visible_tab_address(uia: &IUIAutomation, deck: &IUIAutomationElement) -> Option<String> {
    // SAFETY: COM calls on live elements; failures end the walk.
    unsafe {
        let walker = uia.ControlViewWalker().ok()?;
        let mut queue = std::collections::VecDeque::from([(deck.clone(), 0u8)]);
        let mut seen = 0;
        while let Some((el, depth)) = queue.pop_front() {
            seen += 1;
            if seen > 200 {
                return None;
            }
            if seen > 1 && el.CurrentControlType().ok()? == UIA_DocumentControlTypeId {
                if !el.CurrentIsOffscreen().map(|b| b.as_bool()).unwrap_or(true) {
                    return edit_value(&el).filter(|v| looks_like_address(v));
                }
                continue;
            }
            if depth >= 6 {
                continue;
            }
            let mut child = walker.GetFirstChildElement(&el).ok();
            while let Some(c) = child {
                child = walker.GetNextSiblingElement(&c).ok();
                queue.push_back((c, depth + 1));
            }
        }
        None
    }
}

fn read_bar(bar: &Bar) -> Option<String> {
    match bar {
        Bar::Field(el) => edit_value(el),
        Bar::Tabs(deck) => visible_tab_address(&automation()?, deck),
    }
}

/// What the browser window `h` shows in its address bar, or "" (installed web-app windows have none).
fn address_of(h: HWND) -> String {
    let id = h.0 as usize as u64;
    let now = std::time::Instant::now();
    let cached = BAR.with(|b| b.borrow().as_ref().filter(|(w, _, _)| *w == id).map(|(_, el, at)| (el.clone(), *at)));
    match cached {
        Some((Some(bar), _)) => {
            if let Some(v) = read_bar(&bar) {
                return v;
            }
            // the tab deck lives as long as the window: no page on screen right now is not a reason to search
            if matches!(bar, Bar::Tabs(_)) {
                return String::new();
            }
        }
        Some((None, retry_at)) if now < retry_at => return String::new(),
        _ => {}
    }
    let Some(uia) = automation() else { return String::new() };
    let found = find_bar(&uia, h);
    let v = found.as_ref().and_then(read_bar).unwrap_or_default();
    BAR.with(|b| *b.borrow_mut() = Some((id, found, now + NO_BAR_RETRY)));
    v
}

/// `want_url`: also read the address bar when the window is a browser (some rule matches addresses).
pub fn foreground(want_url: bool) -> Option<Fg> {
    // SAFETY: GetForegroundWindow / GetWindowThreadProcessId take no pointers we do not own.
    unsafe {
        let h = GetForegroundWindow();
        if h.0.is_null() {
            return None;
        }
        let mut pid = 0u32;
        GetWindowThreadProcessId(h, Some(&mut pid));
        let mut app = process_name(pid);
        if app == "applicationframehost" {
            if let Some(real) = hosted_app_pid(h, pid) {
                app = process_name(real);
            }
        }
        let url = if want_url && classify::is_browser(&app) { address_of(h) } else { String::new() };
        Some(Fg { app, title: title_of(h), url, window: h.0 as usize as u64, pid })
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

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::UI::WindowsAndMessaging::{EnumWindows, IsWindowVisible};

    /// Manual probe (`cargo test address_bar_probe -- --ignored --nocapture`) with a browser window open:
    /// prints which visible browser windows expose an address bar and how long the first lookup takes.
    #[test]
    fn address_like_values() {
        for v in ["youtube.com/shorts/x", "https://www.youtube.com/shorts/x", "about://x", "a.b"] {
            assert!(looks_like_address(v), "{v}");
        }
        for v in ["", "Search...", "Search with Google or enter address", "hello world", ".hidden"] {
            assert!(!looks_like_address(v), "{v}");
        }
    }

    #[test]
    #[ignore]
    fn address_bar_probe() {
        unsafe extern "system" fn each(h: HWND, lp: LPARAM) -> BOOL {
            // SAFETY: lp points at the Vec below for the duration of EnumWindows.
            let v = unsafe { &mut *(lp.0 as *mut Vec<HWND>) };
            if unsafe { IsWindowVisible(h) }.as_bool() {
                v.push(h);
            }
            BOOL(1)
        }
        let mut all: Vec<HWND> = Vec::new();
        unsafe {
            let _ = EnumWindows(Some(each), LPARAM(&mut all as *mut Vec<HWND> as isize));
        }
        for h in all {
            let mut pid = 0u32;
            unsafe { GetWindowThreadProcessId(h, Some(&mut pid)) };
            let app = process_name(pid);
            if !classify::is_browser(&app) || title_of(h).is_empty() {
                continue;
            }
            let t0 = std::time::Instant::now();
            let url = address_of(h);
            let first = t0.elapsed();
            let t1 = std::time::Instant::now();
            let again = address_of(h);
            // never print a real address: only whether this is the test page opened for the probe
            let mine = std::env::var("PROBE_PID").ok().and_then(|p| p.parse::<u32>().ok()) == Some(pid);
            let what = if url.contains("youtube.com/shorts/TF8hwkjnQbM") {
                "TEST PAGE".to_string()
            } else if url.is_empty() {
                "none".to_string()
            } else if mine {
                format!("test window shows {url:?}")
            } else {
                "<other page>".to_string()
            };
            println!("{app}: address={what} first={first:?} cached={:?} same={}", t1.elapsed(), url == again);
        }
    }
}
