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
- [ ] Test Focus Guard on real macOS (Accessibility title path, Cmd+W) and Linux X11/XWayland machines (compiled in CI only so far)
- [ ] Focus Guard: per-site Shorts detection needs the URL (tab titles do not say Shorts); consider a browser extension later
- [ ] Move the Focus Guard tab strings (the `TEXT` block in `src/renderer/settings/Focus.tsx` and `overlay/behavior/focusStrings.ts`) into the settings i18n catalog

## Next update (v0.4)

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
- [ ] Code-sign the Windows and macOS builds so SmartScreen/Gatekeeper warnings go away
