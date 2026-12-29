<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-cat-dark.png">
  <img src="docs/media/logo-cat.png" alt="CodeCritter logo: a deadpan pixel black cat next to the CodeCritter wordmark" width="430">
</picture>

# CodeCritter

**A tiny pixel companion that lives on your desktop, watches you code, and reacts to your AI agents.**

Free, open source, no telemetry. Windows installer is about 2 MB.

[**Download for Windows**](https://github.com/rsd-06/codecritter/releases/latest) · [Website](https://codecritter.vercel.app) · [AI agents](docs/agents.md) · [Make a character](docs/characters.md) · [Contributing](CONTRIBUTING.md)

<a href="docs/media/launch.mp4"><img src="docs/media/launch-poster.jpg" alt="Watch the 22-second CodeCritter launch video" width="640"></a>

<sub>▶ Watch the 22-second launch video</sub>

<img src="docs/media/hero.gif" alt="The pixel Cat and Dog idling and hopping side by side" width="420">

</div>

---

CodeCritter puts a small pixel character on top of your windows. It follows your cursor with its eyes, types along on a tiny keyboard, gets hot when you type too fast, reminds you to stretch and drink water, runs your Pomodoro timer, and celebrates when your coding agent finishes a task. Inspired by desktop pets like Comnyang, but free, open source and built for developers.

The default character is the original deadpan **Cat**, and there are four more originals: an excitable **Dog**, a wise **Owl**, a sleepy **Frog** and **Count Dusk**, a tiny polite vampire. **Stitch** and **Yoda** are optional fan-art characters (unofficial, see the [disclaimer](#disclaimer)) you can switch to. Seven characters ship in the box, listed in this order: Cat, Dog, Owl, Frog, Count Dusk, Stitch, Yoda. Pick one in Settings → Character or from the tray; new installs start as the Cat, and existing installs keep the character they already chose. The character system is pluggable.

<p align="center">
  <img src="docs/media/cat-idle.gif" alt="Cat idling" width="160">
  <img src="docs/media/cat-knead.gif" alt="Cat kneading while you type" width="160">
  <img src="docs/media/dog-hop.gif" alt="Dog hopping" width="160">
  <img src="docs/media/dog-sleep.gif" alt="Dog sleeping" width="160">
  <br>
  <img src="docs/media/owl-idle.gif" alt="Owl idling" width="160">
  <img src="docs/media/frog-hop.gif" alt="Frog hopping" width="160">
  <img src="docs/media/count-hop.gif" alt="Count Dusk hopping with a swirl of his cape" width="160">
  <img src="docs/media/count-sleep.gif" alt="Count Dusk sleeping upside down" width="160">
</p>

## Features

| # | Feature | What it does |
| --- | --- | --- |
| 1 | Colours | Per-character palette editor with presets and a live preview |
| 2 | Eye follow | Pupils track your cursor across all monitors, and it leans toward a moving cursor |
| 3 | Mochi drag | Grab and fling the critter; it wobbles, and lifting it up pulls its body long while its face stays put |
| 4 | Mouse hunt | Whip the cursor past it and it crouches, wiggles and pounces |
| 5 | Petting | Rub the cursor back and forth over its head for a moment; each character reacts its own way (Yoda draws his lightsaber) |
| 6 | Mini keyboard | Typing makes it lean over two big keys and press them with its paws (key counts only, never key content) |
| 7 | Overheat | Sustained fast typing turns it red and makes it steam |
| 8 | Stretch reminder | Walks to the middle of the screen, grows big and leads a short stretch break move by move (reach up, lean left and right, roll your shoulders, touch your toes) with a countdown; click to finish early |
| 9 | Water reminder | Holds up a cup on your schedule |
| 10 | Paper unroll | Scrolling unspools a paper roll (a scroll for Yoda); on a Shorts or social feed it unrolls further as you near your Focus Guard limit |
| 11 | Thinking along | Shows a thought bubble while your AI agent works |
| 12 | Agent done jump | Hops, chirps and shows a bubble when the agent finishes; alert pose on errors |
| 13 | Pomodoro | Focus/break/long-break loops with a pixel timer beside the critter and tray controls |
| 14 | Message reminders | Scheduled messages (once / daily / weekdays) with a sound |
| 15 | Fixed message | A pinned sticky note above its head |
| 16 | Your name | Bubbles use your name (Yoda keeps his syntax) |
| 17 | Settings sync | Export/import settings, or point at a sync folder to share them across machines |
| 18 | Peek mode | Hides at a screen edge and peeks out while fullscreen apps, videos and games are up, including browser F11 fullscreen; only reminders break through. Click the peeking critter to bring it back |
| 19 | Languages | The settings window and tray menu come in English, Hindi, Tamil, Spanish, German, French, Japanese, Portuguese (Brazil), Simplified Chinese and Traditional Chinese; pick one in Settings > General or follow your system language. Speech-bubble lines are English for now. Translations other than English are machine-generated until a native speaker reviews them: [help us check them](CONTRIBUTING.md#translations) |
| 20 | Focus Guard | Opt-in. Notices when you have been scrolling, watching or playing too long, nudges you, then shrinks, walks to the top edge of that window and tries to get your attention; optionally closes the distracting browser tab (see Privacy) |

Extras: 18 expression presets per character, sleeps when you go idle, synthesised mechanical-keyboard style sounds (clacks for typing, agents and clicks; soft chimes for reminders that repeat louder until you react; a bell for Pomodoro; chirps for Stitch, hums for Yoda, a mrrp for the cat, yips for the dog, hoots for the owl, croaks for the frog, a grand hello for Count Dusk) with volume and per-category toggles, automatic signed updates (can be turned off), scale 1-4x, opacity, do-not-disturb hours, multi-monitor aware, global shortcuts, autostart, quiet by design.

## Characters

Every character is built from small pixel-grid parts and a palette, so colours are fully customisable. 18 expressions each:

**Cat** (the default): a deadpan black cat with heavy, unimpressed lids. Slow blinks when idle, loafs when bored, kneads while you type, flicks its tail at errors and does a big stretch for the stretch reminder. Coats: black, tabby, orange, calico.

![Cat expressions](docs/media/gallery-cat.png)

**Dog**: an excitable puppy with floppy ears. Wags when happy or when your agent finishes, tilts its head while waiting for you, ears fly on the "fetch" hop. Coats: golden, black and white, brown.

![Dog expressions](docs/media/gallery-dog.png)

**Owl**: a tiny wise owl with gold spectacles. Turns its whole head after your cursor, blinks slowly, says "hoo" while your agent thinks, nods when it is proud of you and sleeps with one eye open. Colours: classic, snowy, midnight.

![Owl expressions](docs/media/gallery-owl.png)

**Frog**: a sleepy frog with heavy lids and a lily pad hat. Falls asleep before anyone else, puffs its throat when petted and flicks its tongue when it pounces at the cursor. Colours: classic, strawberry, blue pond.

![Frog expressions](docs/media/gallery-frog.png)

**Count Dusk**: an original pint-sized vampire, theatrical and very polite. His cape swirls when he hops and opens like bat wings when you carry him, and he sleeps hanging upside down. Colours: classic, midnight, rose.

![Count Dusk expressions](docs/media/gallery-count.png)

**Stitch** and **Yoda**: optional fan-art characters (unofficial, see the [disclaimer](#disclaimer)), with the same 18 expressions. They are not the default and are not used in the logo or the README media; switch to them in Settings → Character.

Want to add your own? See [docs/characters.md](docs/characters.md).

## AI agent integration

CodeCritter listens on a tiny loopback-only HTTP endpoint. Agents report `thinking`, `tool`, `done`, `error` and `attention` events through a zero-dependency hook script. Open **Settings > Agents** and click **Install**: CodeCritter edits the agent's config for you (idempotently, with a backup, and it can uninstall just as cleanly).

| Agent | One-click install | Notes |
| --- | --- | --- |
| Claude Code | Yes | `~/.claude/settings.json` hooks |
| Codex CLI | Yes | `notify` command |
| Cursor | Yes | `~/.cursor/hooks.json` |
| Gemini CLI | Yes | Hooks in `~/.gemini/settings.json` |
| Antigravity | Yes | Shares Gemini's settings file |
| Kiro | Yes | User-level `.kiro.hook` files |
| GitHub Copilot CLI | Yes | `~/.copilot/hooks/codecritter.json` |
| OpenCode | Yes | Plugin in `~/.config/opencode/plugin/` |
| Devin and anything else | Manual | One `curl` call, see below |

Manual setup, exact file formats, the HTTP API and troubleshooting: [docs/agents.md](docs/agents.md).

## Install

### Download

Grab the latest build for your OS from the [Releases page](https://github.com/rsd-06/codecritter/releases):

- **Windows**: `CodeCritter_*_x64-setup.exe` (installer, per-user, no admin needed; about 2.1 MB) or `CodeCritter_*_x64_en-US.msi`. The installer downloads the Microsoft WebView2 runtime only if your PC lacks it (it ships with Windows 11 and current Windows 10).
- **macOS**: `CodeCritter_*_universal.dmg` (Apple Silicon + Intel, macOS 13+), or `brew install --cask rsd-06/tap/codecritter` once the tap is published. See [docs/macos.md](docs/macos.md) for the first-run steps (Input Monitoring permission).
- **Linux** (Ubuntu 22.04/24.04, Debian 12, Arch; X11 and Wayland via XWayland): `.deb` (`sudo apt install ./CodeCritter_*.deb`), `.AppImage` (`chmod +x`, run; `--appimage-extract-and-run` without FUSE) or the AUR package `codecritter-bin`. GNOME needs the AppIndicator extension for the tray. Details, Wayland limits and the optional evdev input mode: [docs/linux.md](docs/linux.md).

> Windows builds are **unsigned** and macOS builds are **ad-hoc signed, not notarized** for now. Windows SmartScreen shows "Windows protected your PC": click **More info > Run anyway**. On macOS right-click the app, choose **Open**, then confirm (or run `xattr -dr com.apple.quarantine /Applications/CodeCritter.app`). CodeCritter is a menu-bar/tray app and has no Dock icon.

### Build from source

CodeCritter is a [Tauri 2](https://tauri.app) app: a Rust shell around a TypeScript/Canvas/React front end. You need Node 22+, a stable Rust toolchain ([rustup](https://rustup.rs)), and the platform prerequisites from the [Tauri guide](https://tauri.app/start/prerequisites/) (MSVC Build Tools + WebView2 on Windows, Xcode CLT on macOS, `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libxdo-dev libxtst-dev` on Debian/Ubuntu). Python 3.10+ is only needed to regenerate image assets.

```sh
git clone https://github.com/rsd-06/codecritter.git
cd codecritter
npm ci
npm run dev            # tauri dev: the app with hot reload
npm run dist           # tauri build: installers in <target>/release/bundle/ (nsis + msi on Windows)
npm run test:rust      # Rust unit tests
```

Regenerate the brand assets and README media (needs a Python venv with Pillow). The logo, app icon and tray icon are the Cat's head, drawn as hand-tuned 16 and 32 px grids in `tools/logo.py`:

```sh
python -m venv .venv
.venv\Scripts\pip install -r tools\requirements.txt      # Windows (use .venv/bin/pip on macOS/Linux)
npm run sprites:export                                    # render frames with the real engine
.venv\Scripts\python.exe tools\logo.py                    # site logo, favicons, OG images, docs/media/logo-cat.png
.venv\Scripts\python.exe tools\make_icons.py              # build/icon.*, resources/tray/*
npx tauri icon build/icon.png                             # regenerate src-tauri/icons (delete its android/ and ios/)
.venv\Scripts\python.exe tools\make_icons.py              # again: restores the pixel-exact .ico/.icns/32/64 there
.venv\Scripts\python.exe tools\make_icons.py media        # README expression galleries and GIFs
```

## Usage

- **Tray / menu-bar icon**: switch character, start/pause/skip/stop Pomodoro, peek mode, pause reactions, mute, hide/show, Settings, Quit. The tray icon is the CodeCritter cat, whichever character is on screen.
- **Right-click the critter** for the same menu. **Drag** it anywhere; its position is remembered per monitor.
- **Shortcuts** (global): `Ctrl/Cmd+Alt+P` toggle peek, `Ctrl/Cmd+Alt+H` hide/show, `Ctrl/Cmd+Alt+S` open Settings.
- **Settings window**: character and colours, reactions, reminders, Pomodoro, messages, pinned note, agents, Focus Guard, general (name, size, opacity, sound, start with the computer (on by default), do-not-disturb, peek, sync).
- **Focus Guard** (Settings > Focus Guard, off by default): per-category budgets (short video & social 10 min, video 30, games 20; optional daily total). Over budget, the critter says so and walks straight to the top edge of that window, at full size, where it patrols left and right until you leave it. Two small buttons ride along: ✕ "Stop nudging" (quiet until you have been away from it for 2 minutes) and +5 "5 more min" (once per stretch; dragging the critter away does not buy a second one). Optionally, "close it for me" counts down 10 seconds (click the critter to cancel) and sends Ctrl+W / Cmd+W to that same browser window; it is off by default, browsers only, never for games. It never acts while you are typing, pauses during do-not-disturb hours and Pomodoro breaks, only nudges during fullscreen peek, and the tray has "Pause Focus Guard for 1 hour". The rule list (sites, web addresses and apps) is editable. YouTube Shorts are recognised by their address (`youtube.com/shorts`), since their tab titles do not say Shorts; Microsoft Store apps (Netflix, Prime Video) are matched by their real app name. Windows reads tab titles and the browser address bar (Chrome, Edge, Brave, Opera, Vivaldi, Firefox, Zen); Linux (X11) reads tab titles; macOS reads them only if you have already granted Accessibility (app-level rules work without).
- **Config file**: `settings.json` in the app config folder: `%APPDATA%\dev.codecritter.app\settings.json` on Windows, `~/Library/Application Support/dev.codecritter.app/settings.json` on macOS, `~/.config/dev.codecritter.app/settings.json` on Linux. The agent token and port live in `~/.codecritter/`.

## Privacy

Privacy is a feature, not a footnote.

- **No telemetry, no analytics.** The only network request CodeCritter ever makes is the update check: a plain HTTPS GET of `latest.json` from this repository's GitHub Releases, with no identifiers and nothing about you or your usage. Turn it off in Settings > General > Automatic updates (then it never connects at all), or check by hand with "Check for updates now".
- **Updates are signature-verified.** New versions are downloaded in the background and installed only after their minisign signature matches the public key built into the app, then installed when you are idle (2+ minutes, no Pomodoro running) or when you quit from the tray. The critter tells you afterwards.
- **Keystrokes are never recorded.** The global input hook is aggregated in the Rust shell into counts and rates (keys per second, scroll delta, mouse speed). Key identities never leave the input hook and are never stored or logged.
- **Loopback only.** The agent endpoint binds to `127.0.0.1`, requires a random per-install token, rejects browser requests, and is rate limited. Events can only animate the critter.
- Agent messages (for speech bubbles) are shown and discarded; they are not stored.
- **Focus Guard is the one feature that reads window titles, and it is opt-in.** Off by default. When you turn it on, every 2 seconds the Rust shell reads the app name and window title of the window in front (Windows: foreground window + process image name, plus the address shown by a browser in front, read through Windows UI Automation; macOS: frontmost app, plus the title only if Accessibility is already granted, never Screen Recording; Linux: X11 active window), in memory, only to match your rules. Titles, addresses and app names are never stored, logged (even with `CRITTER_DEBUG` only the category is printed), synced, shown to the webview or sent anywhere. The only thing kept is how many minutes you spent in each category today, in a local file (`focus-today.json`), shown in the Today panel. Closing a tab is a separate opt-in toggle.

See [SECURITY.md](SECURITY.md) for the threat model.

## Performance

Efficiency is a design goal: no animation loop while idle (a dirty-flag scheduler redraws ~1-2 times per second at rest and at most ~12 fps while animating), software rendering with a single WebView2 renderer process, adaptive cursor polling, and the Settings window is destroyed when closed. The Rust shell uses a few MB on its own. Measured on a Windows 11 box with the **release build installed from the NSIS installer** (idle, overlay visible, about 20 s after launch):

| Metric | Result |
| --- | --- |
| Installer size | NSIS 2.1 MB, MSI 2.9 MB |
| CPU (idle) | ~0.0% |
| Private working set (the Task Manager "Memory" column, app + WebView2 processes) | ~60 MB |
| Private bytes (committed, unshared) | ~91 MB |
| Total working set (counts shared WebView2/Chromium DLL pages) | ~280 MB across 6 processes (the Electron build measured ~190-220 MB with the same method, but ~110 MB private) |
| Idle redraws | ~1.2-1.4 per second (0.8 while asleep) |

Honest note: the WebView2 runtime is shared with Edge and other apps, so the shared-page "working set" is larger than Electron's even though real (private) memory is roughly half. `CRITTER_DEBUG=1` prints input/reminder diagnostics.

## Roadmap

- Code-signed Windows and macOS builds
- More built-in characters and a drop-in character pack loader
- Per-monitor and per-app behaviour rules
- Localised strings (the text layer is already i18n-ready)

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md) (dev setup, scripts, architecture, commit style, how to test agent installers safely) and the architecture notes in [docs/PLAN.md](docs/PLAN.md).

## License

[MIT](LICENSE) for the code. Character artwork is unofficial fan art, see below.

## Disclaimer

CodeCritter is an independent, unofficial, non-commercial fan project. **Stitch is a character of and copyright (c) Disney. Yoda is a character of and copyright (c) Lucasfilm Ltd.** All rights belong to their respective owners. CodeCritter is **not affiliated with, endorsed by or sponsored by** Disney, Lucasfilm, or any of the AI-agent or desktop-pet products mentioned here. The characters are plain pixel-art data and the character system is pluggable, so they can be swapped for original characters at any time. The Cat and Dog are original designs (the cat is inspired by a deadpan-cat look, not a copy of any specific artwork). The MIT license covers the source code only, not the third-party characters it depicts.

The launch video and the site clips feature only the original characters; its music is an original chiptune score generated by `tools/chiptune.py` (nothing to credit).
