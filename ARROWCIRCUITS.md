# Arrow Sensors (Arrow Circuits build of the Scratch editor)

This is the `arrowcircuits` branch (the default branch) of the LCKidsLabs fork of the Scratch editor (https://github.com/LCKidsLabs/sensors), a rebranded fork of scratchfoundation/scratch-editor. It is based on upstream tag `v15.3.0`, commit `ba0da34a331ddf4dc0d2d713b8e0d8ec0486746e`.

It is served as static files at https://sensors.arrowcircuits.com and is part of Arrow Circuits (portal repo `LCKidsLabs/arrowcircuits.com`). The commit that is deployed is always pushed to this public fork first.

## License and trademarks

- License: AGPL-3.0-only. The upstream `LICENSE` is unchanged. The deployed site links to the exact deployed commit (About, Source code, taken from `/arrowcircuits-version.json`).
- Upstream's `TRADEMARK` reserves the Scratch name, logo, Scratch Cat, Gobo, Pico, Nano, Tera and Giga. None of them ship in our build. The only mention is the plain-text credit line in About: "Built on the open-source Scratch editor by the Scratch Foundation (AGPL-3.0)".
- Upstream's branded files that remain in the repo are unreferenced by our build: the menu-bar `scratch-logo.svg`, `scratch-logo-android.svg`, `cat_logo.svg`, `cat-ears.svg`, `nineties_logo.svg`, `oldtimey-logo.svg` and `prehistoric-logo.svg`; the coming-soon `aww-cat.png` and `cool-cat.png`. The deck tutorial screenshots and thumbnails (some show the Scratch Cat) were deleted; see the table below.
- Our mascot art (`packages/arc-library/mascots`, see `MASCOTS.md`) belongs to Arrow Circuits and is outside the AGPL.

## What changed from upstream, and why

- App shell, workspace `packages/arc-sensors-app`: loads the standalone GUI dist (`@scratch/scratch-gui/standalone`) by script tag with `createStandaloneRoot`; our own storage (`arc-storage.js`, saves nothing to a server in Phase 1, library media at `library/<assetId>.<ext>`); a plain DOM About dialog (credit line, AGPL notice, Source code link, deployed commit); `web.config` for IIS 10; the no-phone-home scan (`scripts/check-no-phone-home.js`, run at the end of its build, fails the build on a hit); jest tests. Its build is added to the root `npm run build`.
- Rebrand: logo (`arc-sensors-logo.svg`), page title, favicon, `rebrandMessages` (`src/lib/arc-rebrand.js`) applied over the scratch-l10n editor messages, English strings that said Scratch now say Arrow Sensors.
- No phone-home: analytics are a no-op and GTM stays unset; the Wistia player is gone; the text2speech, translate, microbit, gdxfor, ev3, boost and wedo2 extensions are removed (music, pen, videoSensing, faceSensing and makeymakey are kept); every `scratch.mit.edu` literal reachable from the bundle is neutralized, including the scratch-parser schema `$id`, which is rewritten in the app's copy step; the micro:bit hex is not shipped.
- Libraries: the sprite, costume, backdrop and sound indexes are swapped for `packages/arc-library/index/*.json` through a `NormalModuleReplacementPlugin`; the places that pick the first library item are guarded against an empty library. `packages/arc-library` holds the mascots (under `MASCOTS.md`, outside the AGPL), original art and synthesized sounds (under this repo's AGPL), and the manifests `manifest/*.json`. `scripts/build-library.js` generates `index/*.json` and `LICENSES.md` (both committed) and `build/library/<md5>.<ext>` (not committed), and refuses any upstream library md5. Root `npm run library` runs it, and root `npm run build` runs it first. Counts: 43 sprites, 100 costumes, 20 backdrops, 44 sounds, 164 files, about 2.1 MB. The app's `copy-library.js` copies the files to `/library/<md5>.<ext>` and fails on an upstream md5.
- Library tags: the tag tabs are sprites (mascots, electronics, space, shapes, fantasy), backdrops (space, indoors, outdoors, patterns, fantasy) and sounds (effects, space, notes, wacky).
- Default project: sprite "Spaceman" (standing, md5 `38fc42858ba877b1a2edd5614264cbc7`) on the Space backdrop (`828487a219b08b21fb7e60c049b28d64.svg`) with the Beep sound (`105a3912842938bd11c7213942737619.wav`).
- Decks: `getStarted` (urlId `getStarted`, five image steps) is shown. `sensorsIntro` and `buttonGame` are defined but hidden (named export `arcHiddenDecks`; Phase 3 adds them). Step screenshots exist per locale (en, es, fr, ru) and are taken by `npm run screenshots` (`packages/arc-sensors-app/screenshots`, Playwright in the container).
- Messages: ours are in `packages/scratch-gui/src/lib/arc-l10n` (en, es, fr, ru) and are merged by `withArcMessages` in `reducers/locales.js`.
- Music extension: kept. Its samples ship in this AGPL repo (`packages/scratch-vm/src/extensions/scratch3_music/assets`) with no separate notice. This is a provisional decision (2026-11-28).

## Upstream files touched

Every upstream file that is modified or deleted, with the reason. Paths are relative to the repo root.

| File | Reason |
| --- | --- |
| `.gitignore` | Ignore `packages/arc-sensors-app/build/` and `packages/arc-library/build/`. |
| `package.json` | Add the `packages/arc-sensors-app` workspace so the root build builds it; `build` runs `build-library.js` first; new `library` and `screenshots` scripts. |
| `package-lock.json` | Lock entries for the new workspace. |
| `packages/scratch-gui/src/components/alerts/alert.jsx` | "Scratch" to "Arrow Sensors" in the English message. |
| `packages/scratch-gui/src/components/browser-modal/browser-modal.jsx` | Product name; FAQ link now points at arrowcircuits.com. |
| `packages/scratch-gui/src/components/cards/cards.jsx` | Wistia video player removed; `VideoStep` is a stub that renders nothing; unused propTypes removed. |
| `packages/scratch-gui/src/components/coming-soon/coming-soon.jsx` | Cat PNG imports replaced by a transparent pixel. |
| `packages/scratch-gui/src/components/connection-modal/auto-scanning-step.jsx` | Product name; rebranded strings rewrapped for lint. |
| `packages/scratch-gui/src/components/connection-modal/scanning-step.jsx` | Product name; rebranded strings rewrapped for lint. |
| `packages/scratch-gui/src/components/connection-modal/unavailable-step.jsx` | "Scratch Link" wording removed. |
| `packages/scratch-gui/src/components/connection-modal/update-peripheral-step.jsx` | Product name. |
| `packages/scratch-gui/src/components/crash-message/crash-message.jsx` | Product and team name. |
| `packages/scratch-gui/src/components/loader/loader.jsx` | Loader messages naming cats, nanos and gobos removed. |
| `packages/scratch-gui/src/components/menu-bar/menu-bar.jsx` | Logo imports point at `arc-sensors-logo.svg`, one of them aliased; alt text and "Join" label. |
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
| `packages/scratch-gui/src/lib/libraries/decks/index.jsx` | Deck set replaced by our `getStarted` deck; `sensorsIntro` and `buttonGame` hidden (`arcHiddenDecks`). |
| `packages/scratch-gui/src/lib/libraries/decks/steps/` (deleted) | Upstream tutorial screenshots (some show the Scratch Cat). |
| `packages/scratch-gui/src/lib/libraries/decks/thumbnails/` (deleted) | Upstream deck thumbnails (some show the Scratch Cat). |
| `packages/scratch-gui/src/lib/libraries/decks/*-steps.js` (15 files, deleted) | Upstream per-locale tutorial step lists that pointed at the deleted screenshots. |
| `packages/scratch-gui/src/lib/libraries/decks/translate-image.js` | Picks our per-locale step screenshot, falling back to English; stops bundling the upstream screenshots. |
| `packages/scratch-gui/src/lib/libraries/decks/translate-video.js` | Wistia video ids removed; module kept so imports work. |
| `packages/scratch-gui/src/lib/libraries/sound-tags.js` | Our sound tag tabs. |
| `packages/scratch-gui/src/lib/libraries/sprite-tags.js` | Our sprite tag tabs. |
| `packages/scratch-gui/src/lib/libraries/tag-messages.js` | Messages for our tag names. |
| `packages/scratch-gui/src/lib/libraries/extensions/index.jsx` | Removed text2speech, translate, microbit, gdxfor, ev3, boost, wedo2 entries and their icons. |
| `packages/scratch-gui/src/lib/microbit-update.js` | Micro:bit hex import replaced by `''`; micro:bit removed. |
| `packages/scratch-gui/src/lib/project-fetcher-hoc.jsx` | Default asset and project hosts are empty. |
| `packages/scratch-gui/src/lib/titled-hoc.jsx` | Default title "Arrow Sensors Project". |
| `packages/scratch-gui/src/reducers/locales.js` | Run editor messages through `rebrandMessages`, then merge our messages with `withArcMessages`. |
| `packages/scratch-gui/test/unit/components/cards.test.jsx` | Video test skipped (Wistia removed). |
| `packages/scratch-gui/test/unit/util/translate-video.test.js` | Rewritten for the emptied module. |
| `packages/scratch-gui/webpack.config.js` | `NormalModuleReplacementPlugin` for the library indexes; dist copies `arc-library/index/*.json`. |
| `packages/scratch-vm/src/engine/runtime.js` | Removed the scratch.mit.edu extension-service fetch queues. |
| `packages/scratch-vm/src/extension-support/extension-manager.js` | Dropped the removed extensions from `builtinExtensions`. |
| `packages/scratch-vm/src/util/scratch-link-websocket.js` | Device-manager host changed to `127.0.0.1`. |

New files inside upstream packages: `packages/scratch-gui/src/components/menu-bar/arc-sensors-logo.svg`, `packages/scratch-gui/src/lib/arc-rebrand.js`, `packages/scratch-gui/src/lib/arc-l10n/` (`index.js`, `decks.json`, `default-project.json`, `library.json`), `packages/scratch-gui/src/lib/default-project/828487a219b08b21fb7e60c049b28d64.svg` (our Space backdrop), `.../38fc42858ba877b1a2edd5614264cbc7.svg` (Spaceman costume), `.../105a3912842938bd11c7213942737619.wav` (Beep), `packages/scratch-gui/src/lib/libraries/decks/arc-steps.js`, `.../decks/arc-steps/` (step screenshots), `.../decks/arc-thumbnails/` (deck thumbnails), `packages/scratch-gui/test/unit/arc-default-project.test.js`, `packages/scratch-gui/test/unit/util/arc-rebrand.test.js`, `packages/scratch-gui/test/unit/util/arc-decks.test.js`. The Phase 1 white backdrop `373aad46a05f3ffbeecac8ef4f06b8f7.svg` was ours and is deleted.

Our own workspaces and files: `packages/arc-sensors-app/` (the app shell above, including `scripts/copy-library.js` and `screenshots/`), `packages/arc-library/` (`manifest/*.json`, `scripts/build-library.js`, `scripts/make-sounds.js`, `mascots/`, `media/`, generated `index/*.json` and `LICENSES.md`, `MASCOTS.md`, `README.md`), and this file.


## Tests

- `packages/arc-sensors-app/test`: jest (storage, version file, no-phone-home scan, `arc-library.test.js` for the library).
- scratch-gui unit tests: `cards.test.jsx` video test skipped, `translate-video.test.js` rewritten, `arc-rebrand.test.js` added, `arc-default-project.test.js` updated for the new default project, `util/arc-decks.test.js` added.
- Test counts (Phase 2): arc-sensors-app jest 4 suites, 18 passed; scratch-gui unit 53 suites, 343 passed, 2 skipped.

## Build and deploy

Node 24 only, in Podman, through the portal repo's `scripts\Invoke-SensorsNode.ps1` (`npm ci --no-audit && npm run build`, about 13 minutes fresh). Output: `packages/arc-sensors-app/build` (about 33 MB, 357 files, of which 164 are library media). The scratch-parser schema `$id` rewrite (`https://scratch.mit.edu/` to `https://arrowcircuits.com/schemas/`) happens in `packages/arc-sensors-app/webpack.config.js`'s copy step, and `.hex` files are never copied. Deploy with the portal repo's `scripts\Deploy-Sensors.ps1` (`-WhatIf` first).

## Merging upstream

1. Fetch the new release tag (from the portal repo): `scripts\Invoke-OrgGit.ps1 -C ..\sensors fetch --tags https://github.com/scratchfoundation/scratch-editor.git`.
2. Merge the tag into `arrowcircuits` and resolve conflicts in the files listed under Upstream files touched.
3. Rerun the build and the no-phone-home scan.
4. Update the base tag and commit at the top of this file.
