# tasks.md — CodeCritter progress tracker

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · owner in brackets. Full spec: `docs/PLAN.md`.

## P0 Foundation  [lead + scaffold agent]
- [x] Project dir, git, Python venv (`.venv` + Pillow)
- [x] docs/PLAN.md, tasks.md, CLAUDE.md, MEMORY.md
- [x] electron-vite + TS scaffold, all deps installed, scripts (dev, build, typecheck, test, lint, playground)
- [x] `src/shared/{types,ipc,constants,defaults}.ts` exactly per PLAN §4
- [x] vitest + eslint + prettier config, `.editorconfig`, `.gitignore`, MIT LICENSE
- [x] Stub entrypoints so `npm run build` works; playground served by `npm run playground`
- [x] GitHub Actions CI (typecheck + test, ubuntu/windows/macos)
- [x] Public GitHub repo created + pushed (github.com/rsd-06/codecritter)

## P1 Core
### A. Character engine [agent-A] — owns `src/renderer/overlay/**`, `src/renderer/playground/**`
- [x] Pixel renderer (64×64 logical, integer scale, no smoothing), main loop w/ fixed dt, pause when hidden
- [x] Part-based rig format + compiler (text grid + palette → ImageBitmap cache), unit tests
- [x] Stitch rig: big ears, blue body, light-blue belly, dark eye patches, all mouths/paw poses/props
- [x] Yoda rig: green, long pointed ears, robe, cane, wrinkles, all mouths/paw poses/props
- [x] Procedural pupils (eye-follow), blink, breathing idle
- [x] Effects: squash/stretch spring, tint (overheat), scale-up (stretch), hop, particles (steam, hearts, Zzz, sparkles), paper roll
- [x] Speech bubble (pixel font), thought bubble, pinned note, pomodoro timer widget
- [x] WebAudio synth sounds per character (chirp/gibberish for Stitch, hum for Yoda), volume
- [x] Mock bridge + playground page with buttons/sliders for every event
- [x] Expression system (18 presets x 2 characters, ear poses, blink-on-change) + expression gallery page
- [x] Dirty-flag scheduler (~12 fps max, ~1-2 redraws/s idle), pooled particles, audio context suspend

### B. Main process shell [agent-B] — owns `src/main/{index,store,tray,shortcuts,autostart}.ts`, `src/main/windows/**`, `src/main/input/**`, `src/preload/**`
- [x] Single-instance, app lifecycle, no dock icon on mac (tray app)
- [x] Overlay window (transparent, click-through, hit-test toggling, drag, persisted position, multi-monitor clamp)
- [x] uiohook input monitor → InputSample @10Hz (counts only) + fallback
- [x] Cursor poller → CursorSample @30Hz (throttled to 5Hz when idle)
- [x] electron-store w/ defaults + migration + broadcast on change
- [x] Tray menu (character switch, pomodoro, peek, pause reactions, settings, quit), global shortcuts, autostart
- [x] Preload bridges per contract

### C. Agent integration [agent-C] — owns `src/main/agents/**`, `bin/**`, `docs/agents.md`
- [x] Loopback HTTP server w/ token, rate limit, validation, tests
- [x] `bin/critter-hook.mjs` zero-dep CLI (stdin JSON parse, 300ms timeout, always exit 0)
- [x] Installers + uninstallers: claude-code, codex, cursor, gemini/antigravity, kiro, copilot, opencode — tests w/ temp HOME
- [x] docs/agents.md (manual setup + generic curl for Devin/others)

## P2 Features
### D. Behaviour [agent-D] — owns `src/renderer/overlay/behavior/**`
- [x] State machine w/ priorities + tests
- [x] All reactions: eye follow, drag/mochi, hunt, purr, knead, overheat, stretch, water, paper, thinking, done-jump, alert, sleep, peek, message
- [x] Name personalisation in all strings (Yoda-speak variants for Yoda)

### E. Scheduler & system [agent-E] — owns `src/main/scheduler/**`, `src/main/peek/**`, `src/main/sync.ts`
- [x] Stretch/water interval reminders, custom messages (once/daily/weekdays), DND window — tests w/ fake timers
- [x] Pomodoro engine + tray/settings controls — tests
- [x] Peek detector (fullscreen foreground heuristic) + manual toggle
- [x] Settings sync (export/import + sync folder watch)

### F. Settings UI [agent-F] — owns `src/renderer/settings/**`
- [x] React app: Character (pick + palette editor + presets + live preview), Reactions, Reminders, Pomodoro, Messages, Pinned note, Agents (install/uninstall/test), General (name, scale, opacity, sound, autostart, DND, peek, sync), About

## P3 Ship
- [x] Icons via `tools/make_icons.py` (venv) from sprite export
- [x] electron-builder (win nsis+portable, mac dmg, linux AppImage+deb), release workflow on tags
- [x] README (features, GIFs, install, agents, privacy), CONTRIBUTING, character-authoring guide

## P4 Polish
- [x] Idle CPU < 1% (0.0%)
- [ ] Memory < 150MB working set: not achievable on Electron (bare Electron = 206 MB); ours 190-220 MB, private ~110 MB; experiments in MEMORY.md
- [ ] Bug bash from Opus browser review
- [x] CI green on ubuntu/windows/macos; platform-independent peek tests; release workflow fixed (tags + dispatch only); .npmrc removed from repo

## P2.5 integration fixes
- [x] Auto-peek false positive: Windows uses SHQueryUserNotificationState (koffi); mac/linux heuristic tightened; unit tests with injected query
- [x] Peek edges: renderer honours settings.peek.edge (rotated head for left/right), shared PEEK_VISIBLE_FRACTION, default edge bottom, playground edge selector
- [x] Settings Pomodoro tab: pomodoroState()/onPomodoro contract + IPC + PLAN.md �4 update
- [x] External links via shell.openExternal, navigation locked to app URLs
- [x] Playground cold-cache Invalid hook call (optimizeDeps + dedupe)
- [x] Bubble text capped to 2 lines, clamped inside stage when scaled
- [x] Fallback hook scripts forward stdin message (prompt/message/last_assistant_message)

## v0.2 Tauri port (spec: docs/TAURI_PLAN.md)
- [x] Rust toolchain on D:\dev-tools; Electron preserved at tag `electron-final`
- [x] T1 Foundation: scaffold, store, windows, bridge, tray, shortcuts, autostart, cursor hit-test click-through
- [x] T2a Input (rdev) + cursor + peek
- [x] T2b Agents server + installers (Rust) + tests
- [x] T2c Scheduler + pomodoro + sync (Rust) + tests
- [x] T3 Ship: bundles (NSIS 1.5 MB + MSI 2.1 MB), CI (cargo test on 3 OSes), tauri-action draft release workflow, Electron removed, docs, release metrics

## v0.2 QA (after Tauri migration) [lead-requested by user]
- [x] Full end-to-end mock scenario run of every feature on the Tauri build (scripted: input bursts, scroll, cursor near/far/over, petting, drag/shake, idle→sleep, reminders, pomodoro cycle, messages, pinned note, name, peek on/off all edges, agent events for every agent, settings round-trip, export/import, tray, shortcuts) with screenshots + metrics. Done: `docs/QA-v0.2.md` (14 PASS, 2 PARTIAL: real 300 s sleep and multi-monitor; 3 bugs fixed, open issues O1-O7 listed there)
- [x] Real Claude Code integration: install hook from Settings → AI Agents (writes real ~/.claude/settings.json, with backup), run a real `claude -p` prompt, confirm thinking → done reactions, then verify uninstall restores the file

- [x] QA follow-ups: agent Install UX + inline result + debug CRITTER_AGENT_HOME, reminder queue, peek hit-testing + note hidden + toggle logging, NSIS registry cleanup, async open_settings (see docs/QA-v0.2.md "Fixed in the follow-up pass")

## v0.2 Launch (after QA)
- [x] Windows installer (Tauri NSIS .exe + MSI) attached to a GitHub Release; tested install → run → uninstall on this machine
- [x] Landing page (single page, interactive, clean + vibrant, minimal): hero with live character demo, all features, AI agents, download button → latest release, contact details, open-source/contribute CTA; deployed on Vercel
- [x] Launch video via brag skill; embedded on site + README
- [x] Launch video re-cut with the original Cat and Dog only (engine-rendered, original chiptune); old cut archived in archive/legacy-media/
- [x] Open-source hygiene: issue/PR templates, CODE_OF_CONDUCT, good-first-issue labels, Discussions on
- [x] Launch kit for X / Threads / Instagram (rsd_exe): post drafts, thread, reel script + captions, posting schedule; Show HN / Reddit / Product Hunt drafts (user posts)

## Art & eye-tracking pass [art agent] - owns overlay/characters, overlay/engine, playground, tools media
- [x] Stitch likeness: wide high ears (notch on left ear, navy interior + pink inner), glossy tilted oval eyes with one highlight in darker patches, big navy nose, very wide mouths, crown marking + stripes, chest patch, stubby arms with dark claws
- [x] Yoda likeness: long horizontal drooping ears with pink inner, wide bald head + wisps, heavy brow + wrinkles, half-lidded green-brown irises with dark pupils, thin wide mouth, cream tunic under brown cloak + sash, three-fingered hands, gnarled gimer stick
- [x] ~20% smaller on screen via native redraw (integer scaling kept; stage/window constants unchanged)
- [x] Bubbles / pomodoro / particles / peek anchored to character metrics + anchors (head top, eyes)
- [x] Eye tracking: per-eye mapping from real eye screen positions (behavior/look.ts + tests), convergence, symmetric rounding, critically damped smoothing, peek rotation, irises clipped to eye whites
- [x] Regenerated sprites, icons, tray, README media
- [x] Final handoff: after QA + release are verified and published, copy the published Windows installer (NSIS .exe, + .msi) to C:\Users\rsudh\Downloads\Installers for the user to install manually (check C: free space first; installer is ~1.5 MB)

## v0.2.1 patch
- [x] Auto peek detects browser F11 fullscreen (foreground-window geometry; maximised windows, including with an auto-hide taskbar, do not count)
- [x] Signed auto-update (updater + process plugins, idle/quit install, Updated bubble, settings + tray)
- [x] Scroll fix: exact wheel hook (small touchpad deltas), direction-aware paper, speed scaling
- [x] Sound redesign + autoplay fix, click frenzy, escalating reminders, per-category toggles
- [x] Release v0.2.1: version bumped; tag and publish the draft so latest.json goes live (maintainer)

## i18n: translate the settings UI (#6) [i18n agent] - owns `src/renderer/i18n/**`, `src/renderer/settings/**`, `src-tauri/src/i18n.rs`
- [x] Dependency-free typed catalog (`en.json` source of truth, partial locales fall back to English), `t(key, params)` with `{name}` interpolation and plurals, unknown keys fail typecheck
- [x] `language` setting ("system" or a locale code), validated in `store.rs`, live selector in Settings > General
- [x] Every settings string extracted (tabs, banners, dialogs, toasts, validation errors) and the tray / context-menu labels (Rust reads the same JSON via `include_str!`)
- [x] English, Hindi, Tamil, Spanish, German, French, Japanese, Portuguese (Brazil), Simplified Chinese (non-English marked `_reviewed: false`)
- [x] Catalog completeness, `t()` and language-resolution tests (TS and Rust); CONTRIBUTING "Translations"
- [ ] Follow-up: speech-bubble lines (`strings.ts`) and Rust agent-installer messages are still English

## v0.3 characters [art agent] - owns overlay/characters, character art, picker, tray character menu, media
- [x] Kit: per-rig touches (`frame`/`motion` hooks, back/front layers, asymmetric ears, eye offsets, body swap) + `Character.nextChange` folded into the driver's wake-up; sclera-eye options (lid brows, lid clip, keys, lashes); arm outline key
- [x] Stitch likeness pass: wide flat koala skull + cheeks, bigger notched ears with perk/droop, bigger glossy eyes (2 glints), big oval nose, wider mouths and grins, darker back markings
- [x] Cat (deadpan black cat): heavy-lid stare, lid-slant brows, slow blink, loaf when bored/relaxed, kneading, tail flick on worried/annoyed, tail up when happy, stretch; coats Black/Tabby/Orange/Calico
- [x] Dog (original puppy): floppy ears, tongue-out grins, tail wag (happy / agent done), head tilt (curious/thinking/waiting), ears fly on the fetch hop; coats Golden/Black & white/Brown
- [x] Mavis (fan art; REMOVED from the release, kept on branch `worktree-agent-a916e74569547abf8`): bob with bangs, blue eyes, fangs, black dress, striped stockings, bat wings on hops, sleeping bat; presets Classic/Midnight purple/Daywalker
- [x] Voice lines (cat deadpan, dog excitable, Mavis playful) + voices (mrrp, yips, pitched chatter)
- [x] Settings picker grid (4 live previews, per-card preset dots, per-character palette labels); tray Character submenu
- [x] Registry, gallery, playground, sprite export, icons/tray/media (gallery-cat/dog/mavis), characters.test.ts
- [x] Default character = Cat (defaults.ts/defaults.json, Rust store fallback + tray icon fallback, tests); order Cat, Dog, Stitch, Yoda in picker, tray, playground
- [x] Site: hero opens with the Cat, switcher order Cat/Dog/Stitch/Yoda, new "Available characters" section (Stitch/Yoda text-only), copy/FAQ/JSON-LD updated; README and docs/characters.md updated

## v0.3 branding [brand agent] - owns tools/logo.py, tools/make_icons.py (icons), build/icon.*, src-tauri/icons, resources/tray, site logo/favicons/OG, archive/legacy-media
- [x] Cat-head mark from cat.ts (hand-tuned 32 + 16 px grids, cream rim for dark backgrounds) + pixel wordmark lockup; explored bare head / rose badge / head + paw, kept the bare head
- [x] App icon: rose rounded tile + head (build/icon.png 1024, icon-512, .ico 16-256, .icns), src-tauri/icons via `npx tauri icon` with pixel-exact ico/icns/32/64
- [x] One brand tray set (cat-16/32 + @2x, catTemplate[@2x]); tray.rs no longer switches per character
- [x] Site header logo (index/download/404), favicons, apple-touch, PWA icons, og.png + og-download.png (Cat + Dog); README top image docs/media/logo-cat.png
- [x] Retired Stitch/Yoda logo, icons, tray, favicons, OG and README hero moved (git mv) to archive/legacy-media/ (nothing references it)
- [x] README media only Cat + Dog: new hero.gif (engine-rendered), cat/dog GIF row; Stitch/Yoda text-only; their README GIFs/galleries + launch video/poster archived
- [ ] Site still shows gallery-stitch/yoda.png (site/public/media) in its character section; the launch video is now Cat + Dog

## v0.3 macOS
- [x] Overlay: transparent, no shadow, status level, canJoinAllSpaces + fullScreenAuxiliary (verified on macOS 14 arm64 and macOS 15 Intel CI: window layer 25, transparent in screenshots)
- [x] Input: own listen-only CGEventTap (counts only) replaces rdev on macOS; Input Monitoring first-run bubble + Settings banner + auto-start once granted
- [x] Peek: fullscreen detection via CGWindowList bounds (pure decision fn + tests)
- [x] Tray template icon + left click opens the menu; Cmd+Option shortcuts; LaunchAgent autostart; hook script in Resources/bin
- [x] Ad-hoc signing (signingIdentity "-"); release.yml signs + notarizes automatically when APPLE_* secrets exist
- [x] CI: .github/workflows/macos-smoke.yml (macos-14 + macos-15-intel), tools/macos-smoke.sh
- [x] Homebrew cask packaging/homebrew/codecritter.rb, docs/macos.md
- [ ] Maintainer: Apple Developer account (signing + notarization secrets), create rsd-06/homebrew-tap and publish the cask, test on a real Mac (keystroke reactions, Spaces, fullscreen peek, sound)
## v0.3 Linux [platform/linux]
- [x] Wayland strategy: GDK_BACKEND=x11 (XWayland) by default, CRITTER_WAYLAND=1 opt-out (platform/linux/session.rs)
- [x] X11 fullscreen peek detection (x11rb, EWMH) feeding the pure `peek::decide_x11`, unit-tested
- [x] XDG autostart .desktop; tray failure no longer aborts startup + one-time hint bubbles (tray host missing, dead input on Wayland)
- [x] Updater: AppImage self-updates, .deb/AUR show "update available" and open the releases page
- [x] WebKitGTK autoplay (media without user gesture), deb depends/recommends, rpm depends
- [x] Optional evdev input backend (feature `evdev`, opt-in `~/.codecritter/evdev` / CRITTER_EVDEV=1, `input` group)
- [x] CI: linux-smoke.yml (build on ubuntu-22.04; ubuntu 22.04/24.04, debian 12, arch containers under Xvfb; AUR makepkg job); release.yml Linux on ubuntu-22.04
- [x] AUR PKGBUILD + .SRCINFO + update.sh (packaging/aur), docs/linux.md
- [ ] WSLg / podman local verification (blocked on apt packages in Ubuntu-24.04)
- [ ] Publish codecritter-bin to the AUR (maintainer account, steps in docs/linux.md)
## v0.3 motion [motion/v0.3] - owns src-tauri/src/motion.rs, winmgr window motion, overlay engine mochi/shear/scheduler, behavior/hover
- [x] Click-through gate re-asserts hover state (fixes peek/pause right-click falling through to the app behind); regression test behavior/hover.test.ts
- [x] Mochi drag: window follows the cursor on a critically damped spring (Rust animator, 60 Hz only while moving); squash/stretch from window velocity, volume preserving, clamped 0.8..1.25; crisp row-shear lean; release settle + floor snap + landing squash
- [x] One easing vocabulary for window moves (motion.rs: ease_in_out_cubic + tween_ms) for peek in/out, scale changes, takeover; atomic move+resize (SetWindowPos on Windows, one main-thread turn elsewhere)
- [x] Stretch takeover: travel to the screen centre, grow through whole scales, exaggerated stretch routine until click/pet or 20 s, then home; skipped in DND / fullscreen / peek / hidden / reduced motion; tray "Stretch now"
- [x] Scheduler: display rate (rAF) only while interacting, 30 fps for the on-screen routine, otherwise the 12 fps / sleep cadence
- [x] Settings: Reduce motion toggle (`reducedMotion`)
- [ ] Lead: macOS/Linux CI smoke of the animator (`place` uses run_on_main_thread there; only cargo check on Windows locally)

## v0.3 Focus Guard [focus agent] - owns src-tauri/src/focus/**, overlay/behavior/focus*.ts, overlay/engine/focusUi.ts, settings/Focus.tsx, shared/focus.ts
- [x] Pure rule classifier + budget state machine (Rust, 45 unit tests incl. escalation, snooze, DND/break, peek, typing, close safety)
- [x] Foreground sampling every 2 s: Windows (HWND title + image name), macOS (NSWorkspace + Accessibility title only if already granted), Linux X11 (_NET_ACTIVE_WINDOW + WM_CLASS)
- [x] Nudge bubble per character voice (Yoda syntax, cat deadpan), soft sound
- [x] Visit: critter shrinks one step, walks to the window's top edge (set_peek_position trip, never persisted), antics, Back to work / 5 more minutes
- [x] Optional close-the-tab: 10 s cancellable countdown, Ctrl+W / Cmd+W only to the same known browser window, never games, off by default
- [x] Guards: DND hours, Pomodoro breaks, typing, peek (nudge only), tray 'Pause Focus Guard for 1 hour'
- [x] Settings > Focus Guard tab: privacy note, budgets, daily total, close toggle with warning, Today panel, rule editor
- [x] README / PLAN / TODO / MEMORY updated (privacy wording: the one feature that reads titles, opt-in, local only)
- [x] Live check on Windows with a local <title>YouTube</title> page: nudge, shrink + walk to the top edge + antics, Back to work, 5 more minutes, close countdown cancel, Ctrl+W closing only the test tab (see MEMORY.md)
- [ ] Real-machine tests on macOS and Linux (compiled by CI only)

## v1.0.0
- [x] Drag, typing, petting and stretch rework
- [x] New original characters: Owl, Frog, Count Dusk (strings, sounds, presets, settings, tray, 10 languages, site, README)
- [x] Click the peeking critter to bring it back; Traditional Chinese
- [x] Site clips, galleries and launch video re-recorded with the original characters
- [ ] Release v1.0.0 (maintainer's go-ahead)
