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
- No phone-home: analytics are a no-op and GTM stays unset; the Wistia player is gone; decks are empty until Phase 2; the text2speech, translate, microbit, gdxfor, ev3, boost and wedo2 extensions are removed (music, pen, videoSensing, faceSensing and makeymakey are kept); every `scratch.mit.edu` literal reachable from the bundle is neutralized, including the scratch-parser schema `$id`, which is rewritten in the app's copy step; the micro:bit hex is not shipped.
- Libraries: the sprite, costume, backdrop and sound indexes are swapped for `packages/arc-library/index/*.json` (empty until Phase 2) through a `NormalModuleReplacementPlugin`; the places that pick the first library item are guarded against an empty library.
- Default project: sprite "Spaceman" (one costume, the standing spaceman) on a white backdrop, no sounds.
- Music extension: kept. Its samples ship in this AGPL repo (`packages/scratch-vm/src/extensions/scratch3_music/assets`) with no separate notice. This is a provisional decision (2026-11-28).

## Upstream files touched

Every upstream file that is modified or deleted, with the reason. Paths are relative to the repo root.

| File | Reason |
| --- | --- |
| `.gitignore` | Ignore `packages/arc-sensors-app/build/`. |
| `package.json` | Add the `packages/arc-sensors-app` workspace so the root build builds it. |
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
| `packages/scratch-gui/src/lib/default-project/index.ts` | Load our backdrop and Spaceman costume; no sounds. |
| `packages/scratch-gui/src/lib/default-project/messages.js` | Spaceman sprite and costume names replace the cat and meow messages. |
| `packages/scratch-gui/src/lib/default-project/project-data.ts` | Project JSON for Spaceman, new asset ids, empty sounds. |
| `packages/scratch-gui/src/lib/legacy-library-asset-url.ts` | No CDN host; library URLs are `library/<id>.<ext>`. |
| `packages/scratch-gui/src/lib/libraries/decks/index.jsx` | Deck set emptied until Phase 2. |
| `packages/scratch-gui/src/lib/libraries/decks/steps/` (deleted) | Upstream tutorial screenshots (some show the Scratch Cat). |
| `packages/scratch-gui/src/lib/libraries/decks/thumbnails/` (deleted) | Upstream deck thumbnails (some show the Scratch Cat). |
| `packages/scratch-gui/src/lib/libraries/decks/*-steps.js` (15 files, deleted) | Upstream per-locale tutorial step lists that pointed at the deleted screenshots. |
| `packages/scratch-gui/src/lib/libraries/decks/translate-image.js` | Pass-through; stops bundling the tutorial screenshots. |
| `packages/scratch-gui/src/lib/libraries/decks/translate-video.js` | Wistia video ids removed; module kept so imports work. |
| `packages/scratch-gui/src/lib/libraries/extensions/index.jsx` | Removed text2speech, translate, microbit, gdxfor, ev3, boost, wedo2 entries and their icons. |
| `packages/scratch-gui/src/lib/microbit-update.js` | Micro:bit hex import replaced by `''`; micro:bit removed. |
| `packages/scratch-gui/src/lib/project-fetcher-hoc.jsx` | Default asset and project hosts are empty. |
| `packages/scratch-gui/src/lib/titled-hoc.jsx` | Default title "Arrow Sensors Project". |
| `packages/scratch-gui/src/reducers/locales.js` | Run editor messages through `rebrandMessages`. |
| `packages/scratch-gui/test/unit/components/cards.test.jsx` | Video test skipped (Wistia removed). |
| `packages/scratch-gui/test/unit/util/translate-video.test.js` | Rewritten for the emptied module. |
| `packages/scratch-gui/webpack.config.js` | `NormalModuleReplacementPlugin` for the library indexes; dist copies `arc-library/index/*.json`. |
| `packages/scratch-vm/src/engine/runtime.js` | Removed the scratch.mit.edu extension-service fetch queues. |
| `packages/scratch-vm/src/extension-support/extension-manager.js` | Dropped the removed extensions from `builtinExtensions`. |
| `packages/scratch-vm/src/util/scratch-link-websocket.js` | Device-manager host changed to `127.0.0.1`. |

New files inside upstream packages: `packages/scratch-gui/src/components/menu-bar/arc-sensors-logo.svg`, `packages/scratch-gui/src/lib/arc-rebrand.js`, `packages/scratch-gui/src/lib/default-project/373aad46a05f3ffbeecac8ef4f06b8f7.svg` (our backdrop), `packages/scratch-gui/src/lib/default-project/38fc42858ba877b1a2edd5614264cbc7.svg` (Spaceman costume), `packages/scratch-gui/test/unit/arc-default-project.test.js`, `packages/scratch-gui/test/unit/util/arc-rebrand.test.js`.

Our own workspaces and files: `packages/arc-sensors-app/` (the app shell above), `packages/arc-library/` (`index/*.json`, `mascots/spaceman-standing.svg`, `MASCOTS.md`, `README.md`), and this file.

## Tests

- `packages/arc-sensors-app/test`: jest (storage, version file, no-phone-home scan).
- scratch-gui unit tests: `cards.test.jsx` video test skipped, `translate-video.test.js` rewritten, `arc-rebrand.test.js` and `arc-default-project.test.js` added.
- Test counts: see the portal repo's `docs/prompts/sensors-build.md`, Progress, Phase 1.

## Build and deploy

Node 24 only, in Podman, through the portal repo's `scripts\Invoke-SensorsNode.ps1` (`npm ci --no-audit && npm run build`, about 13 minutes fresh). Output: `packages/arc-sensors-app/build` (about 31 MB, 194 files). The scratch-parser schema `$id` rewrite (`https://scratch.mit.edu/` to `https://arrowcircuits.com/schemas/`) happens in `packages/arc-sensors-app/webpack.config.js`'s copy step, and `.hex` files are never copied. Deploy with the portal repo's `scripts\Deploy-Sensors.ps1` (`-WhatIf` first).

## Merging upstream

1. Fetch the new release tag (from the portal repo): `scripts\Invoke-OrgGit.ps1 -C ..\sensors fetch --tags https://github.com/scratchfoundation/scratch-editor.git`.
2. Merge the tag into `arrowcircuits` and resolve conflicts in the files listed under Upstream files touched.
3. Rerun the build and the no-phone-home scan.
4. Update the base tag and commit at the top of this file.
