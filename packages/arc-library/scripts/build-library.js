#!/usr/bin/env node
/*
 * Arrow Sensors Junior library generator (no dependencies).
 *
 * Reads manifest/*.json, validates every referenced file, and writes
 *   index/{sprites,costumes,backdrops,sounds}.json   (committed)
 *   LICENSES.md                                      (committed)
 *   build/library/<md5>.<ext>                        (gitignored)
 * `--check` writes nothing and exits 1 if index/ or LICENSES.md would change.
 * Exits 1 on any validation error or if a file's md5 is an upstream asset md5.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const LIBRARY_ROOT = path.resolve(__dirname, '..');
const UPSTREAM_DIR = path.resolve(__dirname, '../../scratch-gui/src/lib/libraries');
const UPSTREAM_LIBRARIES = ['sprites', 'costumes', 'backdrops', 'sounds'];

// The upstream default-project media that were deleted when the default project was replaced.
const DELETED_DEFAULT_PROJECT_MD5S = [
    '0fb9be3e8397c983338cb71dc84d0b25',
    '83a9787d4cb6f3b7632b4ddfebf74367',
    '83c36d806dc92327b9e7049a565c6bff',
    'bcf454acf82e4504149f7ffe07081dbc',
    'cd21514d0531fdffb22204e0ec5ed84a'
];

// Fragments merge in this order (items keep fragment order); any other fragment follows alphabetically.
const FRAGMENT_ORDER = [
    'spaceman', 'arrow', 'hippo', 'electronics', 'things', 'backdrops', 'sounds'
];

const SVG_MAX_BYTES = 20 * 1024;
const BACKDROP_MAX_BYTES = 40 * 1024;
const BACKDROP_WIDTH = 480;
const BACKDROP_HEIGHT = 360;
// Photographic (bitmap) backdrops: JPEG or PNG, 960x720 at bitmapResolution 2 (the same 480x360 stage area).
const BITMAP_BACKDROP_MAX_BYTES = 350 * 1024;
const BITMAP_BACKDROP_WIDTH = 960;
const BITMAP_BACKDROP_HEIGHT = 720;
const BITMAP_EXTENSIONS = ['jpg', 'png'];
// A third-party bitmap must be public domain or CC0, and must say where it came from.
const BITMAP_LICENSE_PATTERN = /^(Public domain|CC0)/;

const SVG_ALLOWED_ELEMENTS = new Set([
    'svg', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'g', 'defs',
    'lineargradient', 'radialgradient', 'stop', 'clippath', 'use', 'title', 'desc'
]);

const MASCOT_LICENSE = 'Arrow Circuits mascot art, not AGPL (see MASCOTS.md)';
const AGPL_LICENSE = 'AGPL-3.0-only (this repository)';
const DEFAULT_PROVENANCE = [
    {
        prefix: 'mascots/',
        source: 'Original mascot art drawn for Arrow Sensors Junior from Arrow Circuits artwork',
        author: 'Arrow Circuits',
        license: MASCOT_LICENSE
    },
    {
        prefix: 'media/costumes/',
        source: 'Original, drawn for Arrow Sensors Junior',
        author: 'Arrow Circuits',
        license: AGPL_LICENSE
    },
    {
        prefix: 'media/backdrops/',
        source: 'Original, drawn for Arrow Sensors Junior',
        author: 'Arrow Circuits',
        license: AGPL_LICENSE
    },
    {
        prefix: 'media/sounds/',
        source: 'Original, synthesized by scripts/make-sounds.js',
        author: 'Arrow Circuits',
        license: AGPL_LICENSE
    }
];

const md5Of = buffer => crypto.createHash('md5').update(buffer)
    .digest('hex');

const toJson = value => `${JSON.stringify(value, null, 2)}\n`;

/**
 * Collect every assetId found anywhere in a parsed upstream library (nested costumes/sounds too).
 * @param {*} node - parsed JSON value
 * @param {Set<string>} into - set to add to
 * @returns {Set<string>} the same set
 */
const collectAssetIds = (node, into) => {
    if (Array.isArray(node)) {
        node.forEach(child => collectAssetIds(child, into));
    } else if (node && typeof node === 'object') {
        if (typeof node.assetId === 'string') into.add(node.assetId);
        Object.keys(node).forEach(key => collectAssetIds(node[key], into));
    }
    return into;
};

/**
 * @param {string} [upstreamDir] - folder holding the upstream sprites/costumes/backdrops/sounds JSON
 * @returns {Set<string>} every upstream library md5 plus the deleted default-project md5s
 */
const loadUpstreamMd5s = (upstreamDir = UPSTREAM_DIR) => {
    const ids = new Set(DELETED_DEFAULT_PROJECT_MD5S);
    for (const name of UPSTREAM_LIBRARIES) {
        const file = path.join(upstreamDir, `${name}.json`);
        collectAssetIds(JSON.parse(fs.readFileSync(file, 'utf8')), ids);
    }
    return ids;
};

/**
 * Check one SVG against the Arrow Sensors Junior rules.
 * @param {Buffer} buffer - file bytes
 * @param {object} options - {slug, isBackdrop}
 * @returns {{errors: string[], width: number, height: number}} problems found and the root size
 */
const validateSvg = (buffer, {slug, isBackdrop = false} = {}) => {
    const errors = [];
    const text = buffer.toString('utf8');
    const maxBytes = isBackdrop ? BACKDROP_MAX_BYTES : SVG_MAX_BYTES;

    if (buffer.length >= maxBytes) errors.push(`size ${buffer.length} bytes is not under ${maxBytes}`);
    if (buffer.length >= 3 && buffer[0] === 0xEF && buffer[1] === 0xBB && buffer[2] === 0xBF) {
        errors.push('has a BOM');
    }
    if (text.includes('\r')) errors.push('has CR characters (LF line endings only)');
    if (!text.endsWith('\n')) errors.push('has no trailing newline');

    const withoutComments = text.replace(/<!--[\s\S]*?-->/g, '');
    const elementNames = [];
    const tagPattern = /<\s*([A-Za-z][\w:.-]*)([^>]*)>/g;
    let match;
    while ((match = tagPattern.exec(withoutComments)) !== null) {
        const name = match[1].toLowerCase();
        elementNames.push(name);
        if (!SVG_ALLOWED_ELEMENTS.has(name)) errors.push(`forbidden element <${match[1]}>`);
        if (name === 'use' && !/\b(?:xlink:)?href\s*=\s*["']#/.test(match[2])) {
            errors.push('<use> with a non-local href');
        }
    }
    if (/<\s*[A-Za-z]/.test(withoutComments) && elementNames[0] !== 'svg') errors.push('root element is not <svg>');

    if (/\son[a-z]+\s*=/i.test(withoutComments)) errors.push('event attribute');
    if (/\bdata:/i.test(withoutComments)) errors.push('embedded data: URI');
    const stripped = withoutComments.replace(/xmlns(?::\w+)?\s*=\s*["'][^"']*["']/g, '');
    if (/https?:\/\//i.test(stripped)) errors.push('http(s):// URL outside xmlns');
    if (/\bstyle\s*=\s*["'][^"']*url\s*\(\s*["']?(?!#)/i.test(stripped)) errors.push('non-local url() reference');

    let width = 0;
    let height = 0;
    const root = /<svg\b([^>]*)>/.exec(withoutComments);
    if (!root) {
        errors.push('no <svg> root');
    } else {
        const attrs = {};
        const attrPattern = /([\w:-]+)\s*=\s*"([^"]*)"/g;
        let attr;
        while ((attr = attrPattern.exec(root[1])) !== null) attrs[attr[1]] = attr[2];
        if (attrs.xmlns !== 'http://www.w3.org/2000/svg') errors.push('root xmlns is not http://www.w3.org/2000/svg');
        if (!/^\d+$/.test(attrs.width || '') || !/^\d+$/.test(attrs.height || '')) {
            errors.push('root width/height missing or not integers');
        } else {
            width = Number(attrs.width);
            height = Number(attrs.height);
            if (attrs.viewBox !== `0 0 ${width} ${height}`) {
                errors.push(`root viewBox "${attrs.viewBox}" is not "0 0 ${width} ${height}"`);
            }
        }
    }
    if (isBackdrop && (width !== BACKDROP_WIDTH || height !== BACKDROP_HEIGHT)) {
        errors.push(`backdrop is ${width}x${height}, must be ${BACKDROP_WIDTH}x${BACKDROP_HEIGHT}`);
    }

    if (slug) {
        const seen = new Set();
        const idPattern = /<\s*([A-Za-z][\w:.-]*)[^>]*?\sid\s*=\s*"([^"]*)"/g;
        let idMatch;
        while ((idMatch = idPattern.exec(withoutComments)) !== null) {
            const element = idMatch[1].toLowerCase();
            const id = idMatch[2];
            if (seen.has(id)) errors.push(`duplicate id "${id}"`);
            seen.add(id);
            // Gradient and clip ids are referenced by url(#id), so they must be file-unique.
            if (/gradient$|^clippath$/.test(element) && !id.startsWith(`${slug}-`)) {
                errors.push(`id "${id}" is not prefixed "${slug}-"`);
            }
        }
    }
    return {errors, width, height};
};

/**
 * Check one JPEG or PNG backdrop: signature, pixel size, byte cap, and no embedded metadata (EXIF, XMP,
 * IPTC, text chunks), so a photographer's camera data or GPS position never ships.
 * @param {Buffer} buffer - file bytes
 * @param {string} ext - "jpg" or "png"
 * @returns {{errors: string[], width: number, height: number}} problems found and the pixel size
 */
const validateBitmap = (buffer, ext) => {
    const errors = [];
    let width = 0;
    let height = 0;
    if (buffer.length >= BITMAP_BACKDROP_MAX_BYTES) {
        errors.push(`size ${buffer.length} bytes is not under ${BITMAP_BACKDROP_MAX_BYTES}`);
    }
    if (ext === 'jpg') {
        if (buffer.length < 4 || buffer[0] !== 0xFF || buffer[1] !== 0xD8) {
            errors.push('not a JPEG (bad signature)');
        } else {
            let offset = 2;
            while (offset + 4 <= buffer.length) {
                if (buffer[offset] !== 0xFF) {
                    errors.push('corrupt JPEG marker stream');
                    break;
                }
                const marker = buffer[offset + 1];
                if (marker === 0xFF) {
                    offset += 1;
                    continue;
                }
                if (marker === 0xD8 || (marker >= 0xD0 && marker <= 0xD7) || marker === 0x01) {
                    offset += 2;
                    continue;
                }
                if (marker === 0xD9 || marker === 0xDA) break; // end of image / start of scan
                const length = buffer.readUInt16BE(offset + 2);
                if (marker === 0xE1 || marker === 0xED || marker === 0xFE) {
                    errors.push(`has embedded metadata (marker 0x${marker.toString(16)}); strip EXIF/XMP/IPTC/comments`);
                }
                const isFrame = marker >= 0xC0 && marker <= 0xCF && marker !== 0xC4 && marker !== 0xC8 && marker !== 0xCC;
                if (isFrame && width === 0) {
                    height = buffer.readUInt16BE(offset + 5);
                    width = buffer.readUInt16BE(offset + 7);
                }
                offset += 2 + length;
            }
            if (width === 0) errors.push('no JPEG frame header');
        }
    } else if (buffer.length < 33 || buffer.toString('latin1', 1, 4) !== 'PNG' || buffer[0] !== 0x89) {
        errors.push('not a PNG (bad signature)');
    } else {
        let offset = 8;
        while (offset + 8 <= buffer.length) {
            const size = buffer.readUInt32BE(offset);
            const type = buffer.toString('latin1', offset + 4, offset + 8);
            if (type === 'IHDR') {
                width = buffer.readUInt32BE(offset + 8);
                height = buffer.readUInt32BE(offset + 12);
            } else if (['tEXt', 'zTXt', 'iTXt', 'eXIf'].includes(type)) {
                errors.push(`has embedded metadata (${type} chunk); strip it`);
            }
            if (type === 'IDAT' || type === 'IEND') break;
            offset += 12 + size;
        }
        if (width === 0) errors.push('no PNG IHDR chunk');
    }
    if (width !== BITMAP_BACKDROP_WIDTH || height !== BITMAP_BACKDROP_HEIGHT) {
        errors.push(`bitmap backdrop is ${width}x${height}, must be ` +
            `${BITMAP_BACKDROP_WIDTH}x${BITMAP_BACKDROP_HEIGHT}`);
    }
    return {errors, width, height};
};

/**
 * Read the format fields of a PCM WAV header.
 * @param {Buffer} buffer - file bytes
 * @returns {{rate: number, sampleCount: number}} sample rate and frames
 */
const parseWav = buffer => {
    if (buffer.length < 12 || buffer.toString('latin1', 0, 4) !== 'RIFF' || buffer.toString('latin1', 8, 12) !== 'WAVE') {
        throw new Error('not a RIFF/WAVE file');
    }
    let offset = 12;
    let format = null;
    let dataBytes = null;
    while (offset + 8 <= buffer.length) {
        const id = buffer.toString('latin1', offset, offset + 4);
        const size = buffer.readUInt32LE(offset + 4);
        const body = offset + 8;
        if (id === 'fmt ') {
            format = {
                tag: buffer.readUInt16LE(body),
                channels: buffer.readUInt16LE(body + 2),
                rate: buffer.readUInt32LE(body + 4),
                bits: buffer.readUInt16LE(body + 14)
            };
        } else if (id === 'data') {
            dataBytes = Math.min(size, buffer.length - body);
            break;
        }
        offset = body + size + (size % 2);
    }
    if (!format || dataBytes === null) throw new Error('missing fmt or data chunk');
    if (format.tag !== 1) throw new Error('not PCM');
    const frameBytes = format.channels * (format.bits / 8);
    return {rate: format.rate, sampleCount: Math.floor(dataBytes / frameBytes)};
};

const provenanceFor = (relPath, overrides) => {
    const override = overrides[relPath];
    if (override) {
        return {source: override.source, author: override.author, license: override.license};
    }
    const found = DEFAULT_PROVENANCE.find(entry => relPath.startsWith(entry.prefix));
    return found ? {source: found.source, author: found.author, license: found.license} : null;
};

const escapeCell = value => String(value).replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');

const renderLicenses = rows => {
    const lines = [
        '# Arrow Sensors Junior library licenses',
        '',
        'Generated by `packages/arc-library/scripts/build-library.js`. Do not edit by hand.',
        '',
        '| File | md5 | Source | Author | License |',
        '| --- | --- | --- | --- | --- |'
    ];
    for (const row of rows) {
        lines.push(`| ${[row.file, row.md5, row.source, row.author, row.license].map(escapeCell)
            .join(' | ')} |`);
    }
    return `${lines.join('\n')}\n`;
};

const listFragments = manifestDir => {
    if (!fs.existsSync(manifestDir)) return [];
    const present = fs.readdirSync(manifestDir)
        .filter(name => name.endsWith('.json'))
        .map(name => name.slice(0, -'.json'.length));
    const ordered = FRAGMENT_ORDER.filter(name => present.includes(name));
    const rest = present.filter(name => !FRAGMENT_ORDER.includes(name)).sort();
    return ordered.concat(rest);
};

const checkDuplicateNames = (label, names, errors) => {
    const seen = new Set();
    for (const name of names) {
        if (seen.has(name)) errors.push(`${label}: duplicate name "${name}"`);
        seen.add(name);
    }
};

/**
 * Validate the manifest fragments and compute everything the build writes.
 * @param {object} [options] - {root, upstreamMd5s}
 * @returns {{errors: string[], outputs: Object<string, string>, copies: Array<{from: string, to: string}>,
 *     stats: object}} outputs maps a path relative to root to file text; copies lists build/library files
 */
const buildLibrary = (options = {}) => {
    const root = options.root || LIBRARY_ROOT;
    const upstream = options.upstreamMd5s || loadUpstreamMd5s();
    const errors = [];
    const fileCache = new Map(); // relPath -> {md5, ext, buffer, svg, wav} or null
    const overrides = {};
    const merged = {sprites: [], costumes: [], backdrops: [], sounds: []};

    for (const fragment of listFragments(path.join(root, 'manifest'))) {
        const label = `manifest/${fragment}.json`;
        let data;
        try {
            data = JSON.parse(fs.readFileSync(path.join(root, 'manifest', `${fragment}.json`), 'utf8'));
        } catch (e) {
            errors.push(`${label}: ${e.message}`);
            continue;
        }
        for (const key of Object.keys(merged)) {
            for (const item of data[key] || []) merged[key].push({item, label});
        }
        Object.assign(overrides, data.files || {});
    }

    const load = (relPath, where, kind) => {
        if (typeof relPath !== 'string' || !relPath) {
            errors.push(`${where}: missing file path`);
            return null;
        }
        if (relPath.includes('..') || path.isAbsolute(relPath)) {
            errors.push(`${where}: bad path ${relPath}`);
            return null;
        }
        if (!fileCache.has(relPath)) {
            const full = path.join(root, relPath);
            let entry = null;
            if (!fs.existsSync(full)) {
                errors.push(`${where}: missing file ${relPath}`);
            } else {
                const buffer = fs.readFileSync(full);
                const ext = path.extname(relPath).slice(1)
                    .toLowerCase();
                entry = {relPath, buffer, ext, md5: md5Of(buffer)};
                if (upstream.has(entry.md5)) errors.push(`${relPath}: md5 ${entry.md5} is an upstream asset md5`);
                if (!provenanceFor(relPath, overrides)) {
                    errors.push(`${relPath}: no default provenance and no "files" entry in a manifest`);
                }
                if (overrides[relPath]) {
                    for (const field of ['source', 'author', 'license']) {
                        if (!overrides[relPath][field]) errors.push(`${relPath}: "files" entry has no ${field}`);
                    }
                }
            }
            fileCache.set(relPath, entry);
        }
        const entry = fileCache.get(relPath);
        if (!entry) return null;
        if (kind === 'svg') {
            if (entry.ext !== 'svg') {
                errors.push(`${where}: ${relPath} is not an .svg`);
                return null;
            }
            if (!entry.svg) {
                const isBackdrop = relPath.startsWith('media/backdrops/');
                const slug = path.basename(relPath, '.svg');
                entry.svg = validateSvg(entry.buffer, {slug, isBackdrop});
                for (const message of entry.svg.errors) errors.push(`${relPath}: ${message}`);
            }
        } else if (kind === 'bitmap') {
            if (!BITMAP_EXTENSIONS.includes(entry.ext)) {
                errors.push(`${where}: ${relPath} is not an SVG, .jpg or .png`);
                return null;
            }
            if (!entry.bitmap) {
                entry.bitmap = validateBitmap(entry.buffer, entry.ext);
                for (const message of entry.bitmap.errors) errors.push(`${relPath}: ${message}`);
                const given = overrides[relPath];
                if (!given) {
                    errors.push(`${relPath}: a bitmap backdrop needs a "files" entry (source URL, author, license)`);
                } else {
                    if (!/^https:\/\//.test(given.source || '')) errors.push(`${relPath}: source must be an https:// URL`);
                    if (!BITMAP_LICENSE_PATTERN.test(given.license || '')) {
                        errors.push(`${relPath}: license "${given.license}" must start with "Public domain" or "CC0"`);
                    }
                }
            }
        } else if (kind === 'wav') {
            if (entry.ext !== 'wav') {
                errors.push(`${where}: ${relPath} is not a .wav`);
                return null;
            }
            if (!entry.wav) {
                try {
                    entry.wav = parseWav(entry.buffer);
                } catch (e) {
                    errors.push(`${relPath}: ${e.message}`);
                    entry.wav = {rate: 0, sampleCount: 0};
                }
            }
        }
        return entry;
    };

    const soundTagsByFile = {};
    for (const {item} of merged.sounds) soundTagsByFile[item.file] = item.tags || [];

    const costumeEntry = (spec, where, tags, backdrop) => {
        const isBitmap = backdrop && /\.(?:jpg|png)$/i.test(spec.file || '');
        const file = load(spec.file, where, isBitmap ? 'bitmap' : 'svg');
        if (!file) return null;
        if (isBitmap) {
            return {
                name: spec.name,
                assetId: file.md5,
                md5ext: `${file.md5}.${file.ext}`,
                dataFormat: file.ext,
                bitmapResolution: 2,
                rotationCenterX: typeof spec.rotationCenterX === 'number' ? spec.rotationCenterX : BACKDROP_WIDTH,
                rotationCenterY: typeof spec.rotationCenterY === 'number' ? spec.rotationCenterY : BACKDROP_HEIGHT,
                tags
            };
        }
        const defaultX = backdrop ? BACKDROP_WIDTH / 2 : Math.floor(file.svg.width / 2);
        const defaultY = backdrop ? BACKDROP_HEIGHT / 2 : Math.floor(file.svg.height / 2);
        return {
            name: spec.name,
            assetId: file.md5,
            md5ext: `${file.md5}.svg`,
            dataFormat: 'svg',
            bitmapResolution: 1,
            rotationCenterX: typeof spec.rotationCenterX === 'number' ? spec.rotationCenterX : defaultX,
            rotationCenterY: typeof spec.rotationCenterY === 'number' ? spec.rotationCenterY : defaultY,
            tags
        };
    };

    const soundEntry = (spec, where, tags) => {
        const file = load(spec.file, where, 'wav');
        if (!file) return null;
        return {
            name: spec.name,
            assetId: file.md5,
            md5ext: `${file.md5}.wav`,
            dataFormat: 'wav',
            tags,
            rate: file.wav.rate,
            sampleCount: file.wav.sampleCount
        };
    };

    const sprites = [];
    const costumes = [];
    const costumeMd5s = new Set();
    const pushCostume = entry => {
        if (entry && !costumeMd5s.has(entry.assetId)) {
            costumeMd5s.add(entry.assetId);
            costumes.push(entry);
        }
    };

    for (const {item, label} of merged.sprites) {
        const where = `${label} sprite "${item.name}"`;
        const tags = item.tags || [];
        const spriteCostumes = [];
        for (const spec of item.costumes || []) {
            const entry = costumeEntry(spec, `${where} costume "${spec.name}"`, tags, false);
            if (entry) spriteCostumes.push(entry);
        }
        if (!(item.costumes || []).length) errors.push(`${where}: no costumes`);
        checkDuplicateNames(`${where} costumes`, (item.costumes || []).map(c => c.name), errors);
        const spriteSounds = [];
        for (const spec of item.sounds || []) {
            const entry = soundEntry(spec, `${where} sound "${spec.name}"`, soundTagsByFile[spec.file] || []);
            if (entry) spriteSounds.push(entry);
        }
        checkDuplicateNames(`${where} sounds`, (item.sounds || []).map(s => s.name), errors);
        sprites.push({
            name: item.name,
            tags,
            isStage: false,
            costumes: spriteCostumes,
            sounds: spriteSounds,
            variables: {},
            blocks: {}
        });
        spriteCostumes.forEach(pushCostume);
    }
    checkDuplicateNames('sprites', merged.sprites.map(({item}) => item.name), errors);

    for (const {item, label} of merged.costumes) {
        pushCostume(costumeEntry(item, `${label} costume "${item.name}"`, item.tags || [], false));
    }
    checkDuplicateNames('costumes', merged.costumes.map(({item}) => item.name), errors);

    const backdrops = [];
    for (const {item, label} of merged.backdrops) {
        const entry = costumeEntry(item, `${label} backdrop "${item.name}"`, item.tags || [], true);
        if (entry) backdrops.push(entry);
    }
    checkDuplicateNames('backdrops', merged.backdrops.map(({item}) => item.name), errors);

    const sounds = [];
    for (const {item, label} of merged.sounds) {
        const entry = soundEntry(item, `${label} sound "${item.name}"`, item.tags || []);
        if (entry) sounds.push(entry);
    }
    checkDuplicateNames('sounds', merged.sounds.map(({item}) => item.name), errors);

    const rows = [];
    const copies = [];
    const copied = new Set();
    for (const relPath of Array.from(fileCache.keys()).sort()) {
        const entry = fileCache.get(relPath);
        if (!entry) continue;
        const provenance = provenanceFor(relPath, overrides);
        if (provenance) rows.push(Object.assign({file: relPath, md5: entry.md5}, provenance));
        const name = `${entry.md5}.${entry.ext}`;
        if (!copied.has(name)) {
            copied.add(name);
            copies.push({from: relPath, to: path.join('build', 'library', name)});
        }
    }

    const outputs = {
        'index/sprites.json': toJson(sprites),
        'index/costumes.json': toJson(costumes),
        'index/backdrops.json': toJson(backdrops),
        'index/sounds.json': toJson(sounds),
        'LICENSES.md': renderLicenses(rows)
    };
    return {
        errors,
        outputs,
        copies,
        stats: {sprites: sprites.length, costumes: costumes.length, backdrops: backdrops.length, sounds: sounds.length}
    };
};

const main = argv => {
    const check = argv.includes('--check');
    const result = buildLibrary();
    if (result.errors.length) {
        console.error(`build-library: ${result.errors.length} problem(s)`);
        for (const message of result.errors) console.error(`  ${message}`);
        return 1;
    }

    if (check) {
        const stale = Object.keys(result.outputs).filter(rel => {
            const full = path.join(LIBRARY_ROOT, rel);
            return !fs.existsSync(full) || fs.readFileSync(full, 'utf8') !== result.outputs[rel];
        });
        if (stale.length) {
            console.error(`build-library --check: out of date: ${stale.join(', ')} (run npm run library)`);
            return 1;
        }
        console.log('build-library --check: index/ and LICENSES.md are up to date');
        return 0;
    }

    for (const rel of Object.keys(result.outputs)) {
        const full = path.join(LIBRARY_ROOT, rel);
        fs.mkdirSync(path.dirname(full), {recursive: true});
        fs.writeFileSync(full, result.outputs[rel]);
    }
    const target = path.join(LIBRARY_ROOT, 'build', 'library');
    fs.rmSync(target, {recursive: true, force: true});
    fs.mkdirSync(target, {recursive: true});
    for (const copy of result.copies) {
        fs.copyFileSync(path.join(LIBRARY_ROOT, copy.from), path.join(LIBRARY_ROOT, copy.to));
    }
    const s = result.stats;
    console.log(`build-library: ${s.sprites} sprites, ${s.costumes} costumes, ${s.backdrops} backdrops, ` +
        `${s.sounds} sounds; ${result.copies.length} file(s) -> build/library`);
    return 0;
};

module.exports = {
    LIBRARY_ROOT,
    UPSTREAM_DIR,
    DELETED_DEFAULT_PROJECT_MD5S,
    md5Of,
    loadUpstreamMd5s,
    validateSvg,
    validateBitmap,
    parseWav,
    renderLicenses,
    buildLibrary
};

if (require.main === module) {
    process.exitCode = main(process.argv.slice(2));
}
