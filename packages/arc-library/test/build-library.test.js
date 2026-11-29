/* Run with: node --test packages/arc-library/test (no dependencies). Covers JPEG/PNG backdrop handling. */
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {test} = require('node:test');
const {buildLibrary, validateBitmap} = require('../scripts/build-library');

const jpeg = (width, height, extraSegments = []) => {
    const sof = Buffer.alloc(19);
    sof.writeUInt16BE(0xFFC0, 0);
    sof.writeUInt16BE(17, 2);
    sof[4] = 8;
    sof.writeUInt16BE(height, 5);
    sof.writeUInt16BE(width, 7);
    sof[9] = 3;
    return Buffer.concat([Buffer.from([0xFF, 0xD8]), ...extraSegments, sof, Buffer.from([0xFF, 0xD9])]);
};

const png = (width, height, extraChunks = []) => {
    const chunk = (type, body) => {
        const out = Buffer.alloc(12 + body.length);
        out.writeUInt32BE(body.length, 0);
        out.write(type, 4, 'latin1');
        body.copy(out, 8);
        return out;
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
        chunk('IHDR', ihdr), ...extraChunks, chunk('IEND', Buffer.alloc(0))
    ]);
};

const exifSegment = Buffer.from([0xFF, 0xE1, 0x00, 0x04, 0x45, 0x78]);

const license = 'Public domain (US federal government work)';
const provenance = {source: 'https://example.org/file', author: 'An Agency', license};

const makeLibrary = (files, backdrops, overrides) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-library-test-'));
    fs.mkdirSync(path.join(root, 'media', 'backdrops'), {recursive: true});
    fs.mkdirSync(path.join(root, 'manifest'));
    for (const name of Object.keys(files)) fs.writeFileSync(path.join(root, 'media', 'backdrops', name), files[name]);
    fs.writeFileSync(path.join(root, 'manifest', 'backdrops.json'), JSON.stringify({backdrops, files: overrides}));
    return root;
};

const build = (files, backdrops, overrides) => {
    const root = makeLibrary(files, backdrops, overrides);
    try {
        return buildLibrary({root, upstreamMd5s: new Set()});
    } finally {
        fs.rmSync(root, {recursive: true, force: true});
    }
};

test('JPEG and PNG backdrops become bitmapResolution 2 entries centred at 480/360', () => {
    const result = build(
        {'a.jpg': jpeg(960, 720), 'b.png': png(960, 720)},
        [{name: 'A', file: 'media/backdrops/a.jpg', tags: ['ecosystem']},
            {name: 'B', file: 'media/backdrops/b.png', tags: ['ecosystem']}],
        {'media/backdrops/a.jpg': provenance, 'media/backdrops/b.png': provenance}
    );
    assert.deepStrictEqual(result.errors, []);
    const [a, b] = JSON.parse(result.outputs['index/backdrops.json']);
    assert.strictEqual(a.dataFormat, 'jpg');
    assert.strictEqual(a.md5ext, `${a.assetId}.jpg`);
    assert.strictEqual(b.dataFormat, 'png');
    for (const entry of [a, b]) {
        assert.strictEqual(entry.bitmapResolution, 2);
        assert.strictEqual(entry.rotationCenterX, 480);
        assert.strictEqual(entry.rotationCenterY, 360);
    }
    assert.ok(result.outputs['LICENSES.md'].includes('https://example.org/file'));
});

test('wrong pixel size, metadata and oversize files are rejected', () => {
    assert.ok(validateBitmap(jpeg(480, 360), 'jpg').errors.some(e => e.includes('must be 960x720')));
    assert.ok(validateBitmap(png(960, 721), 'png').errors.some(e => e.includes('must be 960x720')));
    assert.ok(validateBitmap(jpeg(960, 720, [exifSegment]), 'jpg').errors.some(e => e.includes('metadata')));
    const text = png(960, 720, [Buffer.concat([Buffer.from([0, 0, 0, 0]), Buffer.from('tEXt'), Buffer.alloc(4)])]);
    assert.ok(validateBitmap(text, 'png').errors.some(e => e.includes('tEXt')));
    const big = Buffer.concat([jpeg(960, 720), Buffer.alloc(360 * 1024)]);
    assert.ok(validateBitmap(big, 'jpg').errors.some(e => e.includes('not under')));
    assert.ok(validateBitmap(Buffer.from('not an image at all, just text'), 'jpg').errors.length > 0);
    assert.ok(validateBitmap(Buffer.from('not an image at all, just text'), 'png').errors.length > 0);
});

test('a bitmap backdrop needs a source URL and a public-domain or CC0 licence', () => {
    const backdrops = [{name: 'A', file: 'media/backdrops/a.jpg', tags: []}];
    const files = {'a.jpg': jpeg(960, 720)};
    assert.ok(build(files, backdrops, {}).errors.some(e => e.includes('needs a "files" entry')));
    assert.ok(build(files, backdrops, {'media/backdrops/a.jpg': Object.assign({}, provenance, {license: 'CC-BY 4.0'})})
        .errors.some(e => e.includes('must start with')));
    assert.ok(build(files, backdrops, {'media/backdrops/a.jpg': Object.assign({}, provenance, {source: 'a photo'})})
        .errors.some(e => e.includes('https://')));
});
