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
- [ ] Website: refresh the Open Graph image and download page imagery to lead with the Cat and Dog (the current ones show Stitch and Yoda).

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
- [ ] Move the Focus Guard tab strings (the `TEXT` block in `src/renderer/settings/Focus.tsx` and `overlay/behavior/focusStrings.ts`) into the settings i18n catalog

## Update 3.5 (v0.3.5): bug fixes, before v0.4

- [ ] Download button gets the file straight away: today every Download button on the site opens the GitHub release page. Detect the visitor's OS and link straight to the latest installer (`https://github.com/rsd-06/codecritter/releases/latest/download/<file>`: Windows `-setup.exe`, macOS `.dmg`, Linux `.AppImage` / `.deb`), with small "other platforms" links underneath. Installer file names carry the version, so either publish version-free copies of the assets in the release workflow or have the site read the latest version at build time
- [ ] Auto-update not reaching installed copies: a friend's laptop was still on 0.3.0 days after 0.3.1 shipped. Investigate on a real install: it only checks 30 s after start and every 6 h while running, and installs only after 2 min idle, so it never updates if the app is not running (see the autostart bug below); also check the per-machine install in Program Files (needs elevation to install silently?), the signature/endpoint in `latest.json`, and add a visible "Check for updates" result + log in Settings
- [ ] Start with the computer, on every platform, on by default: today `autostart` defaults to `false`, so after a restart the app does not come back unless the user turned it on. Default it to `true` (existing installs that never touched the setting get it switched on once, via `store::migrate`), keep the Settings toggle to turn it off, and verify on Windows (Run key / NSIS + MSI), macOS (Login Item) and Linux (`~/.config/autostart`)
- [ ] Bigger critter during a Focus Guard visit: the 80 px perched size (v0.3.1) is still too easy to ignore, which defeats the point. Raise it (e.g. full pet size, or larger), keep it clear of the caption buttons and the address bar, and re-check the patrol span and the ✕ / +5 button placement at the new size

### Motion & props (original art, drawn in our own style for every character)
- [ ] Typing on mini keys: while you type, the critter taps a couple of small pixel keycaps under its paws (key presses dip in time with typing bursts) instead of paws moving in the air
- [ ] Focused lean on cursor movement: when the mouse moves, the critter bends slightly toward the cursor and looks more attentive; eases back when the mouse stops
- [ ] Taller stretch when dragged up: dragging upward stretches the body much further (long, thin "mochi" pull) before it lets go and springs back; keep the wobble on side-to-side shakes
- [ ] Paper unroll while scrolling: when you scroll a feed (X, Instagram, messages), the critter holds a small paper roll and unspools it in time with the scroll. Tie it into Focus Guard: on a feed in a watched category, the unroll gets longer as the streak grows, as a gentle hint before the budget runs out

## Next update (v0.4)

### Top priority: trusted, signed installers

Friends and new users see "unknown publisher" warnings on install. That makes a bad first impression, so this ships before anything else in v0.4.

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

### Website
- [ ] Focus Guard clip in "Look what it can do", as one of the top 4 clips: a Shorts tab goes over budget, the critter walks to the window and patrols its top edge, ✕ / +5 buttons
- [ ] "Buy me a coffee" donation link, top right in the header and again in the footer: an animated pixel-art coffee cup (steam loop) that shakes on hover, next to the text "Buy me a coffee". Payment link/details to be added by the maintainer when implementing

### New original characters

Every new character is an original design with the full kit (18 expressions, poses, typing/overheat, scroll prop, sleep, peek, petting, drag/mochi, eye tracking, stretch takeover, Focus Guard antics), coat or colour presets, voice lines and a gallery image. No look-alikes of studio characters.

- [ ] **Tiny wise owl**: round body, big round eyes with slow blinks, ear tufts, tiny spectacles preset. Touches: head swivel to track the cursor, "hoo" thinking bubble while an AI agent works, nods sagely when the agent is done, dozes with one eye open.
- [ ] **Sleepy frog**: droopy-lidded, squat and green with a pale belly. Touches: yawns, falls asleep fast when idle, tongue-flick at the cursor, hops on agent done, "ribbit" error croak, lily-pad peek.
- [ ] **Count (classic vampire)**: an original chibi take on the public-domain Count Dracula of Bram Stoker's 1897 novel (high-collared cape, slicked hair, tiny fangs). It must be our own design and must not resemble any film or animation version (e.g. not Hotel Transylvania). Touches: cape swirl on hop, turns into a little bat on drag, hangs upside down to sleep, "I vant you to stretch" reminder lines.
- [ ] Replace the text-only "Also in the app" card in the launch video with the new originals once they exist.
- [ ] Website and README: add the new characters to the hero switcher, the "Available characters" section and the clips.

### Not planned

- Mavis (Hotel Transylvania) is not on the roadmap. Her v0.3 work is kept on the branch `worktree-agent-a916e74569547abf8` and will not ship unless the rights situation changes.

## Later

- [ ] Left-click the peeking critter to bring it back (#1)
- [ ] Test the macOS (#2) and Linux (#3) builds on real machines
- [ ] Multi-monitor testing (#4)
- [x] Translate the settings UI and tray menu (#6): English, Hindi, Tamil, Spanish, German, French, Japanese, Portuguese (Brazil), Simplified Chinese. Non-English catalogs are machine-generated and need native-speaker review (see CONTRIBUTING.md "Translations")
- [ ] Translate the speech-bubble lines (`src/renderer/overlay/behavior/strings.ts`, still English only) and the install/uninstall result messages that come from the Rust agent installers
- [ ] Add Traditional Chinese (zh-TW/zh-HK currently falls back to English)
- [ ] Shrink the overlay stage now that characters are smaller (#7)
