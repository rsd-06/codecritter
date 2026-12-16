//! Platforms without a Focus Guard backend (nothing is ever read).

use super::Fg;

pub fn foreground(_want_url: bool) -> Option<Fg> {
    None
}

pub fn window_rect(_id: u64) -> Option<(i32, i32, i32, i32)> {
    None
}

pub fn send_close_tab(_id: u64) -> bool {
    false
}

pub fn caps() -> super::Caps {
    super::Caps { titles: false, can_close: false, platform: "other" }
}
