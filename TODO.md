# TODO

Planned work for upcoming releases. Ideas and help are welcome: open an issue or a discussion.

## Next update (v0.3)

### Characters

- [x] **Make Stitch look even more like Stitch**
  - Head shape: wider, flatter koala-like skull, more pronounced cheeks.
  - Ears: larger and more expressive, with the notches and the droop/perk poses he is known for.
  - Eyes: bigger glossy black eyes with a clearer highlight; tune every one of the 18 expressions.
  - Nose and mouth: the big dark oval nose and the very wide mouth, especially for grins and the alien "ika" expression.
  - Colour: closer two-tone blue body, lighter chest/belly patch and the darker back markings.
  - Check every pose, paw pose and peek edge, and regenerate icons, tray images and site media.
- [x] **New character: Dog**
  - An original pixel dog (not a licensed character) with the full kit: 18 expressions, ears/tail poses, typing, overheat, scroll prop, sleep, peek, petting and drag.
  - Dog-specific touches: tail wag when happy or when the agent finishes, head tilt when waiting for you, "fetch" hop.
  - Palette presets (e.g. golden, black-and-white, brown).
- [x] **New character: Cat**
  - An original pixel cat with the full kit, same as above.
  - Cat-specific touches: slow blink, loaf pose when idle, kneading paws while typing, tail flick on errors, stretch for the stretch reminder.
  - Coat presets (e.g. tabby, black, orange, calico).
- [x] ~~New character: Mavis~~ Mavis removed from the release; kept on a branch (`worktree-agent-a916e74569547abf8`).
- [x] Character picker in Settings and the tray shows all four characters, with previews.
- [x] Default character is now the original Cat (new installs only; saved choices are kept); order everywhere is Cat, Dog, Stitch, Yoda.
- [x] Website: hero switcher and an "Available characters" section (Cat and Dog cards with clips and coats; Stitch and Yoda text-only, linked to the disclaimer).
- [x] Website: refresh the Open Graph image and download page imagery to lead with the Cat and Dog (the current ones show Stitch and Yoda). (Done: both images show the Cat and Dog.)

### Branding

- [x] Rebrand around the original Cat: pixel cat-head logo + two-tone "CodeCritter" wordmark, rose app icon, one brand tray icon (coloured on Windows/Linux, template on macOS), favicons and OG images with the Cat and Dog. Old Stitch/Yoda logo and icon files moved to `archive/legacy-media/`.

### Motion

- [x] Soft "mochi" dragging: smooth follow, gentle squash/stretch and lean, a wobble and a soft landing.
- [x] Stretch reminder comes to the middle of the screen, grows big and stretches with you until you click it.
- [x] Smooth, consistent window moves (peek, size changes) and a Reduce motion setting.
- [x] Fixed: in peek mode the visible head could let clicks fall through to the app behind it.
### Focus Guard

- [x] Opt-in Focus Guard: foreground app/title classifier (Windows, macOS, Linux X11), per-category budgets, nudge, shrink + walk to the window's top edge with antics and Back to work / 5 more minutes buttons, optional close-the-tab (browser only), tray pause, Today panel, rule editor
- [x] Focus Guard re-tested end to end on Windows and reworked (v0.3.1): Shorts found by address (Chrome, Edge, Brave, Firefox, Zen), Store apps matched by real name, walks over as soon as you go over budget, patrols the window's top edge left/right, bigger perched size, icon buttons (✕ Stop nudging, +5 once per stretch)
- [ ] Test Focus Guard on real macOS (Accessibility title path, Cmd+W) and Linux X11/XWayland machines (compiled in CI only so far)
- [ ] Focus Guard: Shorts detection by address on macOS and Linux (Windows reads the address bar since v0.3.1); installed web-app windows (no address bar) still count Shorts as video
- [x] Move the Focus Guard tab strings (the `TEXT` block in `src/renderer/settings/Focus.tsx` and `overlay/behavior/focusStrings.ts`) into the settings i18n catalog (The settings tab is translated; the spoken lines are tracked with the other speech-bubble lines under Later.)

## Update 3.5 (v0.3.5): bug fixes, before v0.4

- [x] Download buttons download the newest installer for the visitor's system directly (version-free release assets, then the download page with install steps)
- [x] Auto-update: updates only arrive while the app runs, and it was not starting with the computer (below); the 6 h check now uses the wall clock so a laptop that slept still checks on wake
- [x] Starts with the computer by default on every platform; existing installs switched on once (settings v2), the Settings toggle still turns it off
- [x] Bigger critter during a Focus Guard visit: full pet size (1.25x for the 1x pet), more headroom above the window edge
- [x] Website: Focus Guard clip (#02 in "Look what it can do")
- [x] Website: "Buy me a coffee" link with an animated pixel cup, top right and in the footer
- [ ] Buy me a coffee: put the real payment link in the `data-coffee` links of `site/index.html` and `site/download.html` (placeholder `#buy-me-a-coffee` today)

## Feature update 4.0 (v0.4)

The feature release: new motion and props. New characters moved to v1.0.0; signed installers to v0.4.5.

### Motion & props (original art, drawn in our own style for every character)
- [x] Typing on mini keys: while you type, the critter taps a couple of small pixel keycaps under its paws (key presses dip in time with typing bursts) instead of paws moving in the air
- [x] Focused lean on cursor movement: when the mouse moves, the critter bends slightly toward the cursor and looks more attentive; eases back when the mouse stops
- [x] Taller stretch when dragged up: dragging upward stretches the body much further (long, thin "mochi" pull) before it lets go and springs back; keep the wobble on side-to-side shakes
- [x] Paper unroll while scrolling: when you scroll a feed (X, Instagram, messages), the critter holds a small paper roll and unspools it in time with the scroll. Tie it into Focus Guard: on a feed in a watched category, the unroll gets longer as the streak grows, as a gentle hint before the budget runs out

### Not planned

- Mavis (Hotel Transylvania) is not on the roadmap. Her v0.3 work is kept on the branch `worktree-agent-a916e74569547abf8` and will not ship unless the rights situation changes.

## Update 4.1 (v0.4.1): motion polish

- [x] Mochi drag, upward: lifting the critter above where it was grabbed pulls it long and thin (up to 1.6x), it stays stretched while held up and springs back with a wobble on release (0.4.0 only stretched while it was moving, so a lift-and-hold barely showed). Sideways drags no longer stretch the body, they only lean
- [x] Mini keyboard: one big keycap under each paw, plain white or black picked from the character's coat (white under the cat and Stitch, black under the dog and Yoda); the pressing paw's key goes down
- [x] Petting: the critter only starts enjoying it after about 2 s of steady rubbing
- [x] Petting reactions per character:
  - Yoda: draws a green lightsaber and holds it up in a ready stance (determined face, no hearts)
  - Cat: pushes its head up into your hand, ears back, eyes squeezed shut, purrs
  - Dog: leans in, ears flopped, tongue out, tail wagging fast
  - Stitch: ears flattened back, big toothy grin, happy side-to-side wiggle
- [x] Start with the computer: re-register 2 min after launch as well (an update or another copy's uninstall deletes the startup entry, and that can land after the launch check)

## Update 4.2 (v0.4.2): startup and updates on Windows

- [x] Start with Windows: the app now writes its own startup entry for the current user (quoted path), instead of relying on the autostart plugin, which tried the machine-wide key first, wrote the path unquoted and hid every error. On some launches the entry never appeared. Re-checked at launch, after 2 min and hourly; failures go to `autostart.log` in the app's local data folder
- [x] Updates on Program Files installs (the `.msi`): installing there needs Windows' permission prompt, which nobody answers while away, so the install hung and the installer crashed. These copies now install on quit or from the Settings button, and say so with a bubble and a status line. Per-user installs (`setup.exe`) still install silently while away

## Verification update 4.5 (v0.4.5)

### Trusted, signed installers (moved from v0.4)

Friends and new users see "unknown publisher" warnings on install. That makes a bad first impression. Moved out of v0.4 so the feature release ships first.

Constraint: free routes only (no paid Apple Developer Program or paid certificates for now).

- [ ] **Windows: remove the SmartScreen "Windows protected your PC" warning**
  - Free: apply to the SignPath Foundation open-source programme (free code-signing certificate for accepted OSS projects; signing runs from GitHub Actions).
  - Free: publish to winget (`winget install CodeCritter`) and a Scoop bucket; installs from package managers do not show the SmartScreen download prompt.
  - Free: a PowerShell one-line installer (`irm https://codecritter.vercel.app/install.ps1 | iex`) that downloads and runs the installer.
  - Paid fallback (not planned): Azure Trusted Signing or an OV/EV certificate.
  - Sign the NSIS `.exe`, the `.msi` and the app binary in the release workflow.
  - Wire it into `tauri.conf.json` (`bundle.windows.signCommand`) plus GitHub secrets, and timestamp every signature.
  - Note: new certificates still build SmartScreen reputation over the first downloads. EV and Trusted Signing get there fastest.
- [ ] **macOS: remove the Gatekeeper "unidentified developer" / "cannot be opened" warning**
  - Free: a Terminal one-line installer (`curl -fsSL https://codecritter.vercel.app/install.sh | sh`). Files fetched with curl are not quarantined, so Gatekeeper does not show the warning. Keep the ad-hoc signature so Apple Silicon can run it.
  - Free: a Homebrew tap (`rsd-06/homebrew-tap`).
  - The download page leads with the one-line installers and keeps the .dmg with clear "right-click → Open" steps.
  - Paid route (not planned, $99/year), kept for reference:
  - Join the Apple Developer Program ($99/year) and create a Developer ID Application certificate.
  - Sign with the hardened runtime and entitlements (Input Monitoring, Accessibility), then notarize and staple the `.app` and `.dmg`.
  - Add the secrets tauri-action expects: `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD` (app-specific) and `APPLE_TEAM_ID`.
  - Replace ad-hoc signing in the release workflow.
- [ ] Check that the auto-updater still works across the signed/unsigned switch: the minisign updater signatures are separate and stay the same. Also check that macOS keeps the Input Monitoring grant after the signing identity changes, or tell users to re-grant it.
- [ ] Verify on clean machines: a fresh Windows user account (no SmartScreen prompt, publisher name shown) and a fresh Mac (opens without the right-click → Open workaround).
- [ ] Remove the "how to get past the warning" notes from the README, the site and the release notes once the signed builds are out.

## Big update 1.0.0 (v1.0.0)

### New original characters (moved from v0.4)

Every new character is an original design with the full kit (18 expressions, poses, typing/overheat, scroll prop, sleep, peek, petting, drag/mochi, eye tracking, stretch takeover, Focus Guard antics), coat or colour presets, voice lines and a gallery image. No look-alikes of studio characters.

- [x] **Tiny wise owl**: round body, big round eyes with slow blinks, ear tufts, tiny spectacles preset. Touches: head swivel to track the cursor, "hoo" thinking bubble while an AI agent works, nods sagely when the agent is done, dozes with one eye open.
- [x] **Sleepy frog**: droopy-lidded, squat and green with a pale belly. Touches: yawns, falls asleep fast when idle, tongue-flick at the cursor, hops on agent done, "ribbit" error croak, lily-pad peek.
- [x] **Count (classic vampire)**: an original chibi take on the public-domain Count Dracula of Bram Stoker's 1897 novel (high-collared cape, slicked hair, tiny fangs). It must be our own design and must not resemble any film or animation version (e.g. not Hotel Transylvania). Touches: cape swirl on hop, turns into a little bat on drag, hangs upside down to sleep, "I vant you to stretch" reminder lines. (Ships as Count Dusk. He keeps his shape on drag and opens bat wings instead of turning into a bat.)
- [x] Replace the text-only "Also in the app" card in the launch video with the new originals once they exist.
- [x] Website and README: add the new characters to the hero switcher, the "Available characters" section and the clips.

### Motion and reminders (v1.0.0)

- [x] Mochi drag stretches on every lift, also after dipping first or at the top of the screen, and pulls longer (up to 2.2x); the face keeps its shape
- [x] Typing: the critter leans over two chunky 3D keys and presses them with its paws
- [x] Petting reacts after 1.2 s of rubbing instead of 2 s
- [x] Stretch reminder is a led break: five moves with a countdown and progress bar, praise at the end, click to finish early
- [x] Stitch keeps his current look (maintainer decision, 2026-12-29: no replacement character)

## Later

- [x] Left-click the peeking critter to bring it back (#1)
- [ ] Test the macOS (#2) and Linux (#3) builds on real machines
- [ ] Multi-monitor testing (#4)
- [x] Translate the settings UI and tray menu (#6): English, Hindi, Tamil, Spanish, German, French, Japanese, Portuguese (Brazil), Simplified Chinese. Non-English catalogs are machine-generated and need native-speaker review (see CONTRIBUTING.md "Translations")
- [ ] Translate the speech-bubble lines (`src/renderer/overlay/behavior/strings.ts`, still English only) and the install/uninstall result messages that come from the Rust agent installers
- [x] Add Traditional Chinese (zh-TW/zh-HK currently falls back to English) (zh-TW, also used for zh-HK and zh-MO; converted from the Simplified catalog, needs a native review.)
- [ ] Shrink the overlay stage now that characters are smaller (#7)
