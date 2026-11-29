# Arrow Sensors Junior (Arrow Circuits build of the Scratch editor)

This is the `arrowcircuits` branch (the default branch) of the LCKidsLabs fork of the Scratch editor (https://github.com/LCKidsLabs/sensorsjr), a rebranded fork of scratchfoundation/scratch-editor. It is based on upstream tag `v15.3.0`, commit `ba0da34a331ddf4dc0d2d713b8e0d8ec0486746e`.

It is served as static files at https://sensorsjr.arrowcircuits.com and is part of Arrow Circuits (portal repo `LCKidsLabs/arrowcircuits.com`). The commit that is deployed is always pushed to this public fork first.

Status: built and deployed 2026-11-28 (live commit `0eeb530`). Owner live test pending. The rename below is committed but not yet deployed; the new host needs the owner's subdomain and DNS setup first.

## Rename (2026-11-28)

- This build was "Arrow Sensors" at sensors.arrowcircuits.com. It is now "Arrow Sensors Junior" at sensorsjr.arrowcircuits.com.
- The BIPES build (`LCKidsLabs/sensors`) took the name "Arrow Sensors" and the sensors host. User messages here that name that other editor (board busy, the setup page) now say Arrow Sensors.
- Kept on purpose: the repo and branch names, the packages `arc-sensors-app` and `arc-library`, the extension id `arcSensors`, the folder `arc_sensors`, all message ids, and file names such as `arc-sensors-logo.svg`.
- GitHub repo renamed 2026-11-28 from LCKidsLabs/sensors to LCKidsLabs/sensorsjr; the old URL now belongs to the BIPES build's repo. The local clone folder is still sensors.
- The block category stays "Sensors" (it never said "Arrow Sensors"). The About credit line is unchanged.
- The menu-bar wordmark text now reads Arrow Sensors Junior (viewBox widened from 1700 to 2240, icon art unchanged). This is provisional and easy to revert.

## License and trademarks

- License: AGPL-3.0-only. The upstream `LICENSE` is unchanged. The deployed site links to the exact deployed commit (About, Source code, taken from `/arrowcircuits-version.json`).
- Upstream's `TRADEMARK` reserves the Scratch name, logo, Scratch Cat, Gobo, Pico, Nano, Tera and Giga. None of them ship in our build. The only mention is the plain-text credit line in About: "Built on the open-source Scratch editor by the Scratch Foundation (AGPL-3.0)".
- Upstream's branded files that remain in the repo are unreferenced by our build: the menu-bar `scratch-logo.svg`, `scratch-logo-android.svg`, `cat_logo.svg`, `cat-ears.svg`, `nineties_logo.svg`, `oldtimey-logo.svg` and `prehistoric-logo.svg`; the coming-soon `aww-cat.png` and `cool-cat.png`. The deck tutorial screenshots and thumbnails (some show the Scratch Cat) were deleted; see the table below.
- Our mascot art (`packages/arc-library/mascots`, see `MASCOTS.md`) belongs to Arrow Circuits and is outside the AGPL.

## What changed from upstream, and why

- App shell, workspace `packages/arc-sensors-app`: loads the standalone GUI dist (`@scratch/scratch-gui/standalone`) by script tag with `createStandaloneRoot`; our own storage (`arc-storage.js`, with a portal asset store for saved projects, library media at `library/<assetId>.<ext>`); a plain DOM About dialog (credit line, AGPL notice, Source code link, deployed commit); `web.config` for IIS 10; the no-phone-home scan (`scripts/check-no-phone-home.js`, run at the end of its build, fails the build on a hit); jest tests. Its build is added to the root `npm run build`.
- Rebrand: logo (`arc-sensors-logo.svg`), page title, favicon, `rebrandMessages` (`src/lib/arc-rebrand.js`) applied over the scratch-l10n editor messages, English strings that said Scratch now say Arrow Sensors Junior.
- No phone-home: analytics are a no-op and GTM stays unset; the Wistia player is gone; the text2speech, translate, microbit, gdxfor, ev3, boost and wedo2 extensions are removed (music, pen, videoSensing, faceSensing and makeymakey are kept); every `scratch.mit.edu` literal reachable from the bundle is neutralized, including the scratch-parser schema `$id`, which is rewritten in the app's copy step; the micro:bit hex is not shipped.
- Libraries: the sprite, costume, backdrop and sound indexes are swapped for `packages/arc-library/index/*.json` through a `NormalModuleReplacementPlugin`; the places that pick the first library item are guarded against an empty library. `packages/arc-library` holds the mascots (under `MASCOTS.md`, outside the AGPL), original art and synthesized sounds (under this repo's AGPL), and the manifests `manifest/*.json`. `scripts/build-library.js` generates `index/*.json` and `LICENSES.md` (both committed) and `build/library/<md5>.<ext>` (not committed), and refuses any upstream library md5. Root `npm run library` runs it, and root `npm run build` runs it first. Counts: 44 sprites, 104 costumes, 20 backdrops, 44 sounds, 168 files, about 2.1 MB. The Traffic Light sprite (electronics, after LED; costumes `traffic-light-off`, `-red`, `-yellow`, `-green`) is original art for the `trafficLight` deck. The app's `copy-library.js` copies the files to `/library/<md5>.<ext>` and fails on an upstream md5.
- Library tags: the tag tabs are sprites (mascots, electronics, space, shapes, fantasy), backdrops (space, indoors, outdoors, patterns, fantasy) and sounds (effects, space, notes, wacky).
- Default project: sprite "Spaceman" (standing, md5 `38fc42858ba877b1a2edd5614264cbc7`) on the Space backdrop (`828487a219b08b21fb7e60c049b28d64.svg`) with the Beep sound (`105a3912842938bd11c7213942737619.wav`).
- Decks: `getStarted`, `sensorsIntro`, `buttonGame` and `trafficLight` are all shown. Step screenshots exist per locale (en, es, fr, ru) and are taken by `npm run screenshots` (`packages/arc-sensors-app/screenshots`, Playwright in the container). Screenshots for the sensor decks are taken with the simulated board.
- `trafficLight` ("Traffic Light with a Distance Sensor", category intermediate, 14 steps; `?tutorial=trafficLight`): the hardware and program of the owner's MIT-licensed project https://github.com/LCKidsLabs/Traffic_Light_With_Ultrasound_Sensor_BIPES, rebuilt with our Sensors blocks. Pico W, HC-SR04 trig GP16 / echo GP17, LEDs red GP14, yellow GP13, green GP12 through 330 ohm resistors. Steps 1-5 are that project's photos (parts collage, wires, Pico and LEDs, sensor, USB cable), shared by every locale; their source and MIT notice are in `decks/arc-steps/CREDITS.md`. Step 6 reuses the `sensorsIntro` Board-menu screenshot. Steps 7-14 are screenshots: the sprite library on Electronics, the `distance` variable, then the program in stages: when flag clicked, forever { set distance to (distance trig 16 echo 17); say distance; if distance < 5 { pins 14 on, 13 off, 12 off, red costume } else { if distance < 10 { yellow } else { green } } }. The if-else chain has no gap at exactly 5 or 10 cm (the original's 50/100 mm thresholds did). A failed reading reports 0, which shows red.
- Refreshing the trafficLight images: after a build, `cd packages/arc-sensors-app && node screenshots/take-screenshots.js --deck=trafficLight` (in the container, copy back `packages/scratch-gui/src/lib/libraries/decks/arc-steps` and `.../arc-thumbnails`). The fixture `screenshots/fixtures/traffic-light.json` uses a 1600 x 1100 viewport (the whole script fits), the `script`, `script+stage+sim` and `stage+sim` crops, `libraryTag`, `simDistances` (one stage picture per distance, set through the logarithmic slider), `variables`, `sameBlocksAs` and `thumbnail` (writes `arc-thumbnails/trafficLight.png`). The photos in steps 1-5 are made once from the project's `res/*.webp` and are not touched by the script. Since Phase 5 the editor sits behind the portal gate, so the script gives every page a fake signed-in portal (`page.route`, as the e2e does) and finds File > Load from the end of the menu. Only the trafficLight images were taken with this version; the other decks' images are from before Phase 5.
- Hardware (trafficLight): the sensor is an RCWL-1601 (owner, 2026-11-28), an HC-SR04-compatible module that runs on 3 to 5 V. The breadboard image feeds its VCC from the Pico's 3V3(OUT) by the long red wire in row B (the top rail is fed from VSYS and GND), with GND, echo and trig straight into the Pico's GND, GP17 and GP16, so the echo stays at 3.3 V and needs no divider. It uses the HC-SR04 `distance` block.
- Sensors extension (Phase 3), built in as `arcSensors` (`packages/scratch-vm/src/extensions/arc_sensors/`):
  - Registered in `extension-manager.js`, first in the extension library. The Board control loads it at editor start, so it is in every toolbox.
  - Connection: Web Serial at 115200 to stock MicroPython in the raw REPL. One command queue with per-command timeouts. Ctrl-C on the stop sign and on disconnect. A replugged board reconnects. Raw-REPL entry is tried twice, for boards that reset when the port opens.
  - Board detection: `os.uname().machine` picks a profile: `pico`, `picow`, `pico2`, `pico2w`, `generic` or `sim`. ESP32 and other MicroPython boards use `generic`.
  - 12 opcodes: `connect`, `whenConnected`, `temperature`, `analogRead`, `digitalRead`, `buttonPressed`, `whenPin`, `setPin`, `setLed`, `setPwm`, `distance`, `dht`, with their menus (temperature unit, analog pin and scale, digital pin, level, on/off, DHT type and value).
  - The hats poll at about 20 Hz, and only while a script uses them. Readings are cached within one frame. DHT readings are cached for 2 s. When no board is connected, reporters give 0 or false and commands do nothing.
  - Board control in the menu bar: "Board: not connected", "connecting…", the board name, or "simulated". Its menu has Connect a board, Use the simulated board, Disconnect and How to set up a board. It shows an error message when a connection fails, including "only one page can use a board at a time" when Arrow Sensors or another tab has the port, no Web Serial (Firefox, Safari) and no MicroPython.
  - Simulated board panel under the stage. `?board=sim` starts the editor with the simulated board. The Distance slider is logarithmic (2 to 400 cm, left half 2 to 28 cm, position 0 to 2500, every whole cm reachable) so projects can hit thresholds like 5 and 10 cm. Every pin in Outputs has a lamp lit while the pin is on. Writing a pin never changes the simulated inputs (writing GP14 leaves Switch GP14 alone).
  - Strings are in `packages/scratch-gui/src/lib/arc-l10n/sensors.json` (en, es, fr, ru).
- Portal integration (Phase 5), in `packages/arc-sensors-app/src/portal/`:
  - Sign-in through the Arrow Circuits portal (`https://arrowcircuits.com`; on localhost only, `?portal=<origin>` overrides it). `arc-portal.js` is a port of the BIPES client: who-am-I, the antiforgery token, the request helper and the projects, assets, share and read-only view routes.
  - The gate (`gate.js`): signed out, it says "Sign in to use the editor", with Sign in and Create account returning to the editor URL, hash included. Other modes: connecting, opening, can't reach, signed out while editing (expired), forbidden, and a view that can't be opened.
  - Autosave (`autosave.js`) with the BIPES rules: 4 s after the last change, every 30 s while changed, and a keepalive flush when the tab is hidden or closed. Every referenced costume and sound is uploaded to the member's portal store before the project is saved. A save the server calls stale shows a bar with Reload and Keep mine. Thumbnails are saved at most once a minute.
  - The session (`project-session.js`, `editor-adapter.js`) resumes the current project, creates one when there is none, and renames the project from the title box. It handles File > New, File > Open… (a picker) and the Share dialog (on, off, copy link). A `#<22-character token>` link copies the shared project into the member's account and drops the hash. `#view/teaching|family|handin/<id>` opens the project read-only in player mode, with no saving.
  - Strings: `packages/arc-sensors-app/src/i18n/{en,es,fr,ru}.json` (keys `arcPortal.*`) and `packages/scratch-gui/src/lib/arc-l10n/portal.json` (menu items).
  - The GUI's own saving is off (`canSave: false`, `noBeforeUnloadHandler: true`); the app saves.
- Messages: ours are in `packages/scratch-gui/src/lib/arc-l10n` (en, es, fr, ru) and are merged by `withArcMessages` in `reducers/locales.js`.
- Music extension: kept. Its samples ship in this AGPL repo (`packages/scratch-vm/src/extensions/scratch3_music/assets`) with no separate notice. This is a provisional decision (2026-11-28).

## Upstream files touched

Every upstream file that is modified or deleted, with the reason. Paths are relative to the repo root.

| File | Reason |
| --- | --- |
| `.gitignore` | Ignore `packages/arc-sensors-app/build/` and `packages/arc-library/build/`. |
| `package.json` | Add the `packages/arc-sensors-app` workspace so the root build builds it; `build` runs `build-library.js` first; new `library` and `screenshots` scripts. |
| `package-lock.json` | Lock entries for the new workspace. |
| `packages/scratch-gui/src/components/alerts/alert.jsx` | "Scratch" to "Arrow Sensors Junior" in the English message. |
| `packages/scratch-gui/src/components/browser-modal/browser-modal.jsx` | Product name; FAQ link now points at arrowcircuits.com. |
| `packages/scratch-gui/src/components/cards/cards.jsx` | Wistia video player removed; `VideoStep` is a stub that renders nothing; unused propTypes removed. |
| `packages/scratch-gui/src/components/coming-soon/coming-soon.jsx` | Cat PNG imports replaced by a transparent pixel. |
| `packages/scratch-gui/src/components/connection-modal/auto-scanning-step.jsx` | Product name; rebranded strings rewrapped for lint. |
| `packages/scratch-gui/src/components/connection-modal/scanning-step.jsx` | Product name; rebranded strings rewrapped for lint. |
| `packages/scratch-gui/src/components/connection-modal/unavailable-step.jsx` | "Scratch Link" wording removed. |
| `packages/scratch-gui/src/components/connection-modal/update-peripheral-step.jsx` | Product name. |
| `packages/scratch-gui/src/components/crash-message/crash-message.jsx` | Product and team name. |
| `packages/scratch-gui/src/components/loader/loader.jsx` | Loader messages naming cats, nanos and gobos removed. |
| `packages/scratch-gui/src/components/gui/gui.jsx` | `ArcSimPanel` between the stage and the sprite pane. Phase 5: passes the optional `arcAccount`, `arcOnNew` and `arcOnOpen` props to the menu bar. |
| `packages/scratch-gui/src/components/menu-bar/file-menu.jsx` | Phase 5: "Open…" after New, shown when `arcOnOpen` is set. |
| `packages/scratch-gui/src/components/menu-bar/menu-bar.jsx` | Logo imports point at `arc-sensors-logo.svg`, one of them aliased; alt text and "Join" label; `ArcBoardControl` after the Edit menu. Phase 5: File > New calls `arcOnNew` when set; passes `arcOnOpen` to the File menu; renders `ArcAccountControl` at the right end. |
| `packages/scratch-gui/src/components/menu-bar/user-avatar.css` | Cat-ears background removed. |
| `packages/scratch-gui/src/components/stage-header/stage-header.jsx` | Logo, alt text and link target. |
| `packages/scratch-gui/src/components/telemetry-modal/telemetry-modal.jsx` | Product and team name; privacy link points at arrowcircuits.com; rebranded strings rewrapped for lint. |
| `packages/scratch-gui/src/components/webgl-modal/webgl-modal.jsx` | Product name; FAQ link points at arrowcircuits.com. |
| `packages/scratch-gui/src/containers/costume-tab.jsx` | Guard against an empty library (no item picked). |
| `packages/scratch-gui/src/containers/sound-tab.jsx` | Guard against an empty library. |
| `packages/scratch-gui/src/containers/stage-selector.jsx` | Guard against an empty library. |
| `packages/scratch-gui/src/containers/target-pane.jsx` | Guard against an empty library. |
| `packages/scratch-gui/src/lib/alerts/index.jsx` | Cloud-data FAQ link points at arrowcircuits.com. |
| `packages/scratch-gui/src/lib/analytics.js` | Replaced by a no-op `event()`. |
| `packages/scratch-gui/src/lib/default-project/0fb9be3e8397c983338cb71dc84d0b25.svg` (deleted) | Scratch Cat costume 2. |
| `packages/scratch-gui/src/lib/default-project/83a9787d4cb6f3b7632b4ddfebf74367.wav` (deleted) | Scratch "pop" sound. |
| `packages/scratch-gui/src/lib/default-project/83c36d806dc92327b9e7049a565c6bff.wav` (deleted) | Scratch "meow" sound. |
| `packages/scratch-gui/src/lib/default-project/bcf454acf82e4504149f7ffe07081dbc.svg` (deleted) | Scratch Cat costume 1. |
| `packages/scratch-gui/src/lib/default-project/cd21514d0531fdffb22204e0ec5ed84a.svg` (deleted) | Upstream backdrop, replaced by our white one. |
| `packages/scratch-gui/src/lib/default-project/index.ts` | Load our Space backdrop, Spaceman costume and Beep sound. |
| `packages/scratch-gui/src/lib/default-project/messages.js` | Spaceman sprite, costume and sound names replace the cat and meow messages. |
| `packages/scratch-gui/src/lib/default-project/project-data.ts` | Project JSON for Spaceman, new asset ids, the Beep sound. |
| `packages/scratch-gui/src/lib/legacy-library-asset-url.ts` | No CDN host; library URLs are `library/<id>.<ext>`. |
| `packages/scratch-gui/src/lib/libraries/backdrop-tags.js` | Our backdrop tag tabs. |
| `packages/scratch-gui/src/lib/libraries/decks/index.jsx` | Deck set replaced by our four decks, `getStarted`, `sensorsIntro`, `buttonGame` and `trafficLight`, all shown (`arcHiddenDecks` removed). |
| `packages/scratch-gui/src/lib/libraries/decks/steps/` (deleted) | Upstream tutorial screenshots (some show the Scratch Cat). |
| `packages/scratch-gui/src/lib/libraries/decks/thumbnails/` (deleted) | Upstream deck thumbnails (some show the Scratch Cat). |
| `packages/scratch-gui/src/lib/libraries/decks/*-steps.js` (15 files, deleted) | Upstream per-locale tutorial step lists that pointed at the deleted screenshots. |
| `packages/scratch-gui/src/lib/libraries/decks/translate-image.js` | Picks our per-locale step screenshot, falling back to English; stops bundling the upstream screenshots. |
| `packages/scratch-gui/src/lib/libraries/decks/translate-video.js` | Wistia video ids removed; module kept so imports work. |
| `packages/scratch-gui/src/lib/libraries/sound-tags.js` | Our sound tag tabs. |
| `packages/scratch-gui/src/lib/libraries/sprite-tags.js` | Our sprite tag tabs. |
| `packages/scratch-gui/src/lib/libraries/tag-messages.js` | Messages for our tag names. |
| `packages/scratch-gui/src/lib/libraries/extensions/index.jsx` | Removed text2speech, translate, microbit, gdxfor, ev3, boost, wedo2 entries and their icons. Added the Sensors entry first, with its icons. |
| `packages/scratch-gui/src/lib/microbit-update.js` | Micro:bit hex import replaced by `''`; micro:bit removed. |
| `packages/scratch-gui/src/lib/project-fetcher-hoc.jsx` | Default asset and project hosts are empty. |
| `packages/scratch-gui/src/lib/titled-hoc.jsx` | Default title "Arrow Sensors Junior Project". |
| `packages/scratch-gui/src/reducers/locales.js` | Run editor messages through `rebrandMessages`, then merge our messages with `withArcMessages`. |
| `packages/scratch-gui/test/unit/components/cards.test.jsx` | Video test skipped (Wistia removed). |
| `packages/scratch-gui/test/unit/util/translate-video.test.js` | Rewritten for the emptied module. |
| `packages/scratch-gui/webpack.config.js` | `NormalModuleReplacementPlugin` for the library indexes; dist copies `arc-library/index/*.json`. |
| `packages/scratch-vm/src/engine/runtime.js` | Removed the scratch.mit.edu extension-service fetch queues. |
| `packages/scratch-vm/src/extension-support/extension-manager.js` | Dropped the removed extensions from `builtinExtensions`; added `arcSensors`. |
| `packages/scratch-vm/src/util/scratch-link-websocket.js` | Device-manager host changed to `127.0.0.1`. |

New files inside upstream packages: `packages/scratch-gui/src/components/menu-bar/arc-sensors-logo.svg`, `packages/scratch-gui/src/lib/arc-rebrand.js`, `packages/scratch-gui/src/lib/arc-l10n/` (`index.js`, `decks.json`, `default-project.json`, `library.json`), `packages/scratch-gui/src/lib/default-project/828487a219b08b21fb7e60c049b28d64.svg` (our Space backdrop), `.../38fc42858ba877b1a2edd5614264cbc7.svg` (Spaceman costume), `.../105a3912842938bd11c7213942737619.wav` (Beep), `packages/scratch-gui/src/lib/libraries/decks/arc-steps.js`, `.../decks/arc-steps/` (step screenshots, the trafficLight photos and `CREDITS.md`), `.../decks/arc-thumbnails/` (deck thumbnails), `packages/scratch-gui/test/unit/arc-default-project.test.js`, `packages/scratch-gui/test/unit/util/arc-rebrand.test.js`, `packages/scratch-gui/test/unit/util/arc-decks.test.js`. Phase 3 adds `packages/scratch-vm/src/extensions/arc_sensors/` (`errors`, `transport`, `python`, `profiles`, `sim-board`, `board`, `index`), `packages/scratch-vm/test/unit/extension_arc_sensors_{transport,python,board,blocks,integration,l10n}.js`, `packages/scratch-vm/test/fixtures/arc-sensors/` (fake serial and raw-REPL transcripts), `packages/scratch-gui/src/components/arc-sensors/` (`board-control`, `sim-panel`), `packages/scratch-gui/src/lib/arc-sensors/board-access.js`, `packages/scratch-gui/src/lib/arc-l10n/sensors.json`, `packages/scratch-gui/src/lib/libraries/extensions/arc-sensors/` (icons), `packages/scratch-gui/test/unit/components/arc-board-control.test.jsx`, `.../arc-sim-panel.test.jsx` and `packages/scratch-gui/test/unit/util/arc-sensors-l10n.test.js`. In the app: `src/micropython-setup.html` (served at `/micropython-setup.html`), `test/micropython-setup.test.js` and the screenshot fixtures `sensors-intro.json`, `button-game.json` and `traffic-light.json`. The Phase 1 white backdrop `373aad46a05f3ffbeecac8ef4f06b8f7.svg` was ours and is deleted. Phase 5 adds `packages/scratch-gui/src/components/arc-portal/` (`account-control.jsx`, `account-control.css`), `packages/scratch-gui/src/lib/arc-l10n/portal.json` (merged by `arc-l10n/index.js`), `packages/scratch-gui/test/unit/components/arc-portal-menu.test.jsx` and `packages/scratch-gui/test/unit/util/arc-portal-l10n.test.js`. In the app: `src/portal/` (`config`, `arc-portal`, `hash`, `gate`, `errors`, `i18n`, `autosave`, `thumbnail`, `project-session`, `editor-adapter`, `dialogs`, with `gate.css` and `dialogs.css`), `src/i18n/`, `e2e/portal.e2e.js` and nine jest files.

Our own workspaces and files: `packages/arc-sensors-app/` (the app shell above, including `scripts/copy-library.js` and `screenshots/`), `packages/arc-library/` (`manifest/*.json`, `scripts/build-library.js`, `scripts/make-sounds.js`, `mascots/`, `media/`, generated `index/*.json` and `LICENSES.md`, `MASCOTS.md`, `README.md`), and this file.


## Tests

- `packages/arc-sensors-app/test`: jest (storage, version file, no-phone-home scan, `arc-library.test.js` for the library, and the portal modules). 14 suites, 125 passed, 0 skipped.
- scratch-gui unit tests: `cards.test.jsx` video test skipped, `translate-video.test.js` rewritten, `arc-rebrand.test.js` added, `arc-default-project.test.js` updated for the new default project, `util/arc-decks.test.js` added (four decks; trafficLight photos shared, screenshots per locale), `arc-sim-panel.test.jsx` covers the logarithmic Distance slider and the output lamps. 58 suites, 386 passed, 2 skipped (the Phase 1 skips).
- scratch-vm `tap:unit`: 3,078 passed (including the traffic light pins on the simulated board).
- `packages/arc-sensors-app/e2e/portal.e2e.js` (`npm run e2e` in the app, after a build): Playwright in the container against a fake portal (`page.route`). 8 of 8 pass: (a) signed-out gate and links, (b) resume with the title, (c) an edit saves (asset PUTs, then the project PUT), (d) share copy, (e) teaching read-only view, (f) `?board=sim` panel, Board says simulated, the temperature reporter reads the slider, (g) `?tutorial=getStarted` opens the deck at step 1, (h) `?tutorial=trafficLight` opens the deck at step 1 and its parts photo loads. `ARC_E2E_BASE_URL=https://sensorsjr.arrowcircuits.com npm run e2e` runs only case (a) against the live site, read-only.
- scratch-gui `test:lint`: 0 errors. The three Phase 1 `no-useless-escape` errors in `webpack.config.js` were fixed in `82147151ab`.

## Setting up a board (MicroPython)

1. Use Chrome or Edge on a computer.
2. Hold BOOTSEL while you plug the Pico in.
3. A drive appears: RPI-RP2 (Pico, Pico W) or RP2350 (Pico 2, Pico 2 W).
4. Download the MicroPython UF2 for that exact board from https://www.raspberrypi.com/documentation/microcontrollers/micropython.html and drag it onto the drive.
5. The board restarts as a MicroPython board.
6. In Arrow Sensors Junior choose Board > Connect a board, pick the port and allow it.
7. The Board control shows the board name.

Only one page can use the board at a time. Close Arrow Sensors (or Thonny, or another tab) first. Other MicroPython boards connect as "MicroPython board" (generic pins, and no temperature unless it is an ESP32). With no hardware, use Board > Use the simulated board, or open `/?board=sim`. The same steps are on `/micropython-setup.html` in en, es, fr and ru.

## Build and deploy

Node 24 only, in Podman, through the portal repo's `scripts\Invoke-SensorsNode.ps1` (`npm ci --no-audit && npm run build`, about 13 minutes fresh). Output: `packages/arc-sensors-app/build` (about 41 MB, 452 files, 171 of them under `library/`; the trafficLight deck adds about 3.1 MB of step images). The scratch-parser schema `$id` rewrite (`https://scratch.mit.edu/` to `https://arrowcircuits.com/schemas/`) happens in `packages/arc-sensors-app/webpack.config.js`'s copy step, and `.hex` files are never copied. Deploy with the portal repo's `scripts\Deploy-Sensors.ps1` (`-WhatIf` first).

## Merging upstream

1. Fetch the new release tag (from the portal repo): `scripts\Invoke-OrgGit.ps1 -C ..\sensorsjr fetch --tags https://github.com/scratchfoundation/scratch-editor.git`.
2. Merge the tag into `arrowcircuits` and resolve conflicts in the files listed under Upstream files touched.
3. Rerun the build and the no-phone-home scan.
4. Update the base tag and commit at the top of this file.
