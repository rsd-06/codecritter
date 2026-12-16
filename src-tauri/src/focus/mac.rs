//! macOS: frontmost application (NSWorkspace: bundle id + name), window title only through the
//! Accessibility API when the user has ALREADY granted it (we never ask, and never use Screen Recording),
//! window frame from CoreGraphics (bounds only, no names) and Cmd+W through a CGEvent.
//! Without Accessibility only app-level rules can match and closing a tab is not offered.
//! Coordinates: CoreGraphics gives points; they are scaled to the physical px the overlay uses.

use super::Fg;
use std::ffi::{c_char, c_void, CStr, CString};

type CFTypeRef = *const c_void;

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct CGPoint {
    x: f64,
    y: f64,
}
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct CGSize {
    width: f64,
    height: f64,
}
#[repr(C)]
#[derive(Clone, Copy, Default)]
struct CGRect {
    origin: CGPoint,
    size: CGSize,
}

const K_CF_NUMBER_SINT32: isize = 3;
const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;
/// kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements
const LIST_ON_SCREEN: u32 = 1 | 16;
/// kCGWindowListOptionIncludingWindow
const LIST_INCLUDING_WINDOW: u32 = 8;
const K_VK_ANSI_W: u16 = 13;
const K_CG_EVENT_FLAG_MASK_COMMAND: u64 = 0x0010_0000;
const K_CG_HID_EVENT_TAP: u32 = 0;

#[link(name = "CoreFoundation", kind = "framework")]
extern "C" {
    fn CFArrayGetCount(a: CFTypeRef) -> isize;
    fn CFArrayGetValueAtIndex(a: CFTypeRef, i: isize) -> CFTypeRef;
    fn CFDictionaryGetValue(d: CFTypeRef, k: CFTypeRef) -> CFTypeRef;
    fn CFNumberGetValue(n: CFTypeRef, ty: isize, out: *mut c_void) -> bool;
    fn CFRelease(r: CFTypeRef);
    fn CFStringCreateWithCString(alloc: CFTypeRef, c: *const c_char, enc: u32) -> CFTypeRef;
    fn CFStringGetCString(s: CFTypeRef, buf: *mut c_char, size: isize, enc: u32) -> bool;
    fn CFGetTypeID(r: CFTypeRef) -> usize;
    fn CFStringGetTypeID() -> usize;
}

#[link(name = "CoreGraphics", kind = "framework")]
extern "C" {
    static kCGWindowLayer: CFTypeRef;
    static kCGWindowBounds: CFTypeRef;
    static kCGWindowOwnerPID: CFTypeRef;
    static kCGWindowNumber: CFTypeRef;
    fn CGWindowListCopyWindowInfo(option: u32, relative_to: u32) -> CFTypeRef;
    fn CGRectMakeWithDictionaryRepresentation(d: CFTypeRef, out: *mut CGRect) -> bool;
    fn CGMainDisplayID() -> u32;
    fn CGDisplayBounds(display: u32) -> CGRect;
    fn CGDisplayPixelsWide(display: u32) -> usize;
    fn CGEventCreateKeyboardEvent(source: CFTypeRef, keycode: u16, down: bool) -> CFTypeRef;
    fn CGEventSetFlags(event: CFTypeRef, flags: u64);
    fn CGEventPost(tap: u32, event: CFTypeRef);
}

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> bool;
    fn AXUIElementCreateApplication(pid: i32) -> CFTypeRef;
    fn AXUIElementCopyAttributeValue(el: CFTypeRef, attr: CFTypeRef, out: *mut CFTypeRef) -> i32;
}

/// Accessibility already granted? (Never prompts: AXIsProcessTrusted, not the WithOptions variant.)
pub fn accessibility_granted() -> bool {
    // SAFETY: no arguments.
    unsafe { AXIsProcessTrusted() }
}

/// Points -> physical px (main display backing scale; mixed-DPI setups are best effort).
fn backing_scale() -> f64 {
    // SAFETY: plain CoreGraphics queries on the main display id.
    unsafe {
        let d = CGMainDisplayID();
        let w = CGDisplayBounds(d).size.width;
        if w > 0.0 {
            (CGDisplayPixelsWide(d) as f64 / w).max(1.0)
        } else {
            1.0
        }
    }
}

/// UTF-8 text of an NSString (null-safe).
///
/// # Safety
/// `s` must be null or a valid NSString.
unsafe fn ns_string(s: *mut objc2::runtime::AnyObject) -> String {
    use objc2::msg_send;
    if s.is_null() {
        return String::new();
    }
    let c: *const c_char = msg_send![s, UTF8String];
    if c.is_null() {
        String::new()
    } else {
        CStr::from_ptr(c).to_string_lossy().into_owned()
    }
}

/// (pid, "bundle.id localized name") of the frontmost application.
fn frontmost() -> Option<(i32, String)> {
    use objc2::{
        msg_send,
        runtime::{AnyClass, AnyObject},
    };
    let cls = AnyClass::get(c"NSWorkspace")?;
    // SAFETY: documented AppKit accessors with matching return types; each result is null-checked.
    unsafe {
        let ws: *mut AnyObject = msg_send![cls, sharedWorkspace];
        if ws.is_null() {
            return None;
        }
        let app: *mut AnyObject = msg_send![ws, frontmostApplication];
        if app.is_null() {
            return None;
        }
        let pid: i32 = msg_send![app, processIdentifier];
        let bid: *mut AnyObject = msg_send![app, bundleIdentifier];
        let name: *mut AnyObject = msg_send![app, localizedName];
        (pid > 0).then(|| (pid, format!("{} {}", ns_string(bid), ns_string(name)).trim().to_lowercase()))
    }
}

/// String value of an AX attribute of `el`, or empty.
///
/// # Safety
/// `el` must be a valid AXUIElement.
unsafe fn ax_string(el: CFTypeRef, attr: &str) -> String {
    let Ok(c) = CString::new(attr) else { return String::new() };
    let key = CFStringCreateWithCString(std::ptr::null(), c.as_ptr(), K_CF_STRING_ENCODING_UTF8);
    if key.is_null() {
        return String::new();
    }
    let mut v: CFTypeRef = std::ptr::null();
    let err = AXUIElementCopyAttributeValue(el, key, &mut v);
    CFRelease(key);
    if err != 0 || v.is_null() {
        return String::new();
    }
    let mut out = String::new();
    if CFGetTypeID(v) == CFStringGetTypeID() {
        let mut buf = vec![0 as c_char; 1024];
        if CFStringGetCString(v, buf.as_mut_ptr(), buf.len() as isize, K_CF_STRING_ENCODING_UTF8) {
            out = CStr::from_ptr(buf.as_ptr()).to_string_lossy().into_owned();
        }
    }
    CFRelease(v);
    out
}

/// Focused window title of `pid` through Accessibility (empty when not granted).
fn ax_title(pid: i32) -> String {
    if !accessibility_granted() {
        return String::new();
    }
    // SAFETY: AX calls on an element created just above; every created object is released.
    unsafe {
        let app = AXUIElementCreateApplication(pid);
        if app.is_null() {
            return String::new();
        }
        let mut title = String::new();
        let Ok(c) = CString::new("AXFocusedWindow") else { return title };
        let key = CFStringCreateWithCString(std::ptr::null(), c.as_ptr(), K_CF_STRING_ENCODING_UTF8);
        if !key.is_null() {
            let mut win: CFTypeRef = std::ptr::null();
            if AXUIElementCopyAttributeValue(app, key, &mut win) == 0 && !win.is_null() {
                title = ax_string(win, "AXTitle");
                CFRelease(win);
            }
            CFRelease(key);
        }
        CFRelease(app);
        title
    }
}

struct Win {
    number: u32,
    bounds: (f64, f64, f64, f64),
}

/// First (topmost) ordinary window of `pid`, or the window numbered `only` when given.
fn find_window(pid: Option<i32>, only: Option<u32>) -> Option<Win> {
    // SAFETY: read-only CoreFoundation / CoreGraphics queries; values are null-checked, the array follows the
    // Create rule and is released once, dictionary values are borrowed.
    unsafe {
        let (opt, rel) = match only {
            Some(n) => (LIST_INCLUDING_WINDOW, n),
            None => (LIST_ON_SCREEN, 0),
        };
        let arr = CGWindowListCopyWindowInfo(opt, rel);
        if arr.is_null() {
            return None;
        }
        let mut found = None;
        for i in 0..CFArrayGetCount(arr) {
            let d = CFArrayGetValueAtIndex(arr, i);
            if d.is_null() {
                continue;
            }
            let int = |key: CFTypeRef| -> Option<i32> {
                let n = CFDictionaryGetValue(d, key);
                let mut v = 0i32;
                (!n.is_null() && CFNumberGetValue(n, K_CF_NUMBER_SINT32, &mut v as *mut i32 as *mut c_void)).then_some(v)
            };
            let (Some(layer), Some(wpid), Some(num)) = (int(kCGWindowLayer), int(kCGWindowOwnerPID), int(kCGWindowNumber))
            else {
                continue;
            };
            if only.is_none() && (layer != 0 || Some(wpid) != pid) {
                continue;
            }
            if only.is_some() && Some(num as u32) != only {
                continue;
            }
            let b = CFDictionaryGetValue(d, kCGWindowBounds);
            let mut r = CGRect::default();
            if b.is_null() || !CGRectMakeWithDictionaryRepresentation(b, &mut r) || r.size.width < 2.0 {
                continue;
            }
            found = Some(Win {
                number: num as u32,
                bounds: (r.origin.x, r.origin.y, r.origin.x + r.size.width, r.origin.y + r.size.height),
            });
            break;
        }
        CFRelease(arr);
        found
    }
}

pub fn foreground(_want_url: bool) -> Option<Fg> {
    let (pid, app) = frontmost()?;
    let window = find_window(Some(pid), None).map_or(0, |w| w.number as u64);
    Some(Fg { app, title: ax_title(pid), url: String::new(), window, pid: pid as u32 })
}

pub fn window_rect(id: u64) -> Option<(i32, i32, i32, i32)> {
    let w = find_window(None, Some(id as u32))?;
    let s = backing_scale();
    let b = w.bounds;
    Some(((b.0 * s) as i32, (b.1 * s) as i32, (b.2 * s) as i32, (b.3 * s) as i32))
}

pub fn is_foreground(id: u64) -> bool {
    frontmost().and_then(|(pid, _)| find_window(Some(pid), None)).is_some_and(|w| w.number as u64 == id)
}

/// Cmd+W to the frontmost window, only if it is still `id` and Accessibility (needed to post events) is granted.
pub fn send_close_tab(id: u64) -> bool {
    if !accessibility_granted() || !is_foreground(id) {
        return false;
    }
    // SAFETY: CGEvent objects are created, posted and released here; a null event is checked.
    unsafe {
        for down in [true, false] {
            let e = CGEventCreateKeyboardEvent(std::ptr::null(), K_VK_ANSI_W, down);
            if e.is_null() {
                return false;
            }
            CGEventSetFlags(e, K_CG_EVENT_FLAG_MASK_COMMAND);
            CGEventPost(K_CG_HID_EVENT_TAP, e);
            CFRelease(e);
        }
    }
    true
}

pub fn caps() -> super::Caps {
    let ax = accessibility_granted();
    super::Caps { titles: ax, can_close: ax, platform: "macos" }
}
