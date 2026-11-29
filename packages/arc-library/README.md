# arc-library

The Arrow Sensors Junior media library: sprites, costumes, backdrops and sounds that the editor's library
pickers show. It is a plain folder, not an npm workspace (no `package.json`). The art and audio are
original (drawn or synthesized here), with one exception: the photographic ecosystem backdrops
(`media/backdrops/*.jpg`) are public-domain or CC0 photographs from US federal agencies and Wikimedia
Commons, each credited in [LICENSES.md](LICENSES.md). Nothing is copied from upstream Scratch. Mascot
terms are in [MASCOTS.md](MASCOTS.md).

## Layout

```
manifest/<group>.json     item metadata, one fragment per owner (spaceman, arrow, hippo, electronics,
                          things, backdrops, sounds); merged in that order, then any others A-Z
mascots/*.svg             mascot art (outside the AGPL, see MASCOTS.md)
media/costumes/*.svg      original non-mascot sprite art
media/backdrops/*.svg     original backdrops (480x360)
media/backdrops/*.jpg|png photographic backdrops (960x720), public domain or CC0 only, see below
test/                     node --test packages/arc-library/test/build-library.test.js (bitmap handling)
media/sounds/*.wav        sounds made by scripts/make-sounds.js
scripts/build-library.js  the generator
index/*.json              GENERATED, committed: sprites, costumes, backdrops, sounds
LICENSES.md               GENERATED, committed: one provenance row per media file
build/library/<md5>.<ext> GENERATED, gitignored: what the app serves at /library/<md5>.<ext>
```

`index/` and `LICENSES.md` are generated. Never edit them by hand: change a manifest or a media
file and regenerate.

## Adding an item

1. Put the file under `mascots/`, `media/costumes/`, `media/backdrops/` or `media/sounds/`.
2. Add it to the owner's fragment in `manifest/`. A sprite lists `name`, `tags`, `costumes` (each
   `name`, `file`, optional `rotationCenterX`/`rotationCenterY`) and optional `sounds`; backdrops,
   standalone costumes and sounds go in their own arrays. Paths are relative to this folder.
   Costumes of one sprite must share the same body anchor, so set the rotation centre explicitly
   when their canvases differ.
3. Run `npm run library` from the repo root and commit the changed `index/*.json` and
   `LICENSES.md` together with the item.

`npm run build` runs the generator first. `node packages/arc-library/scripts/build-library.js --check`
writes nothing and exits 1 if `index/` or `LICENSES.md` are out of date.

## What the generator checks

- Every referenced file exists; no duplicate names in one library (or within one sprite).
- SVG rules: root `width`/`height` integers with `viewBox="0 0 W H"`, only the allowed elements (no
  `text`, `image`, `script`, `style`, `foreignObject`, `filter`, `mask`, external `use`), no event
  attributes, no `http(s)://` except `xmlns`, ids prefixed with the file slug, LF endings with a
  trailing newline, no BOM, under 20 KB (backdrops 40 KB and exactly 480x360).
- Bitmap backdrops (`.jpg`/`.png`): exactly 960x720 (written as `bitmapResolution` 2, rotation centre
  480/360), under 350 KB, real JPEG/PNG headers, and no embedded metadata (EXIF, XMP, IPTC, comments,
  PNG text chunks). Each needs a `files` entry with an `https://` source URL, an author, and a licence
  starting "Public domain" or "CC0"; anything else fails the build.
- WAV files are PCM; `rate` and `sampleCount` come from the header.
- No asset md5 equals an upstream Scratch library md5 or a deleted upstream default-project md5.

## Provenance rule

Photographic backdrops are the only third-party media. Source them only from US federal agencies (NPS,
NOAA, USFWS, USGS, NASA, BLM) or Wikimedia Commons files tagged public domain or CC0 (verify on the file
page; the Commons API `extmetadata.LicenseShortName` shows it). Never Unsplash, Pexels, CC-BY or
CC-BY-SA. Crop to 4:3, resize to 960x720, re-encode as JPEG with metadata stripped (Pillow does it), and
record the file page URL, author and licence in the manifest `files` map.

Every media file has a row in `LICENSES.md` (file, md5, source, author, license). Files under
`mascots/`, `media/costumes/`, `media/backdrops/` and `media/sounds/` get the default provenance for
their folder. Anything else (third-party media, or a different source) needs a `files` entry in a
manifest fragment: `"files": {"<path>": {"source": "<url or text>", "author": "...", "license": "..."}}`.
The generator fails on a file with no provenance.
