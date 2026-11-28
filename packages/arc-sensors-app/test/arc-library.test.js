const childProcess = require('child_process');
const fs = require('fs');
const path = require('path');
const {md5Of, loadUpstreamMd5s, buildLibrary} = require('../../arc-library/scripts/build-library');

// Counts the finished library must reach (the art workers fill these in).
const MIN_COUNTS = {sprites: 40, backdrops: 20, sounds: 40};

const libraryRoot = path.resolve(__dirname, '../../arc-library');
const defaultProject = path.resolve(__dirname, '../../scratch-gui/src/lib/default-project');
const MEDIA_EXTENSIONS = new Set(['.svg', '.wav', '.png', '.jpg', '.jpeg', '.mp3']);

const readIndex = name => JSON.parse(fs.readFileSync(path.join(libraryRoot, 'index', `${name}.json`), 'utf8'));

// Every media file an index entry points at: {md5ext, assetId}.
const indexedAssets = () => {
    const assets = [];
    const add = entry => assets.push({md5ext: entry.md5ext, assetId: entry.assetId});
    for (const sprite of readIndex('sprites')) {
        sprite.costumes.forEach(add);
        sprite.sounds.forEach(add);
    }
    for (const name of ['costumes', 'backdrops', 'sounds']) readIndex(name).forEach(add);
    return assets;
};

// Source file for an index md5ext: the generated copy if the build ran, else the manifest source.
const sourceBytesFor = (md5ext, built) => {
    const generated = path.join(libraryRoot, 'build', 'library', md5ext);
    if (fs.existsSync(generated)) return fs.readFileSync(generated);
    const copy = built.copies.find(c => path.basename(c.to) === md5ext);
    return copy ? fs.readFileSync(path.join(libraryRoot, copy.from)) : null;
};

describe('arc-library', () => {
    const built = buildLibrary();
    const assets = indexedAssets();

    test('manifests validate', () => {
        expect(built.errors).toEqual([]);
    });

    test('every index entry has a file with a matching md5', () => {
        for (const {md5ext, assetId} of assets) {
            const bytes = sourceBytesFor(md5ext, built);
            expect(bytes).not.toBeNull();
            expect(md5Of(bytes)).toBe(assetId);
            expect(md5ext.startsWith(`${assetId}.`)).toBe(true);
        }
    });

    test('every media md5 has a LICENSES.md row', () => {
        const licenses = fs.readFileSync(path.join(libraryRoot, 'LICENSES.md'), 'utf8');
        const rows = licenses.split('\n').filter(line => line.startsWith('| ') && !line.startsWith('| File'));
        for (const {assetId} of assets) {
            expect(rows.some(row => row.includes(`| ${assetId} |`))).toBe(true);
        }
    });

    test('no md5 is an upstream md5', () => {
        const upstream = loadUpstreamMd5s();
        for (const {assetId} of assets) expect(upstream.has(assetId)).toBe(false);
        for (const copy of built.copies) {
            expect(upstream.has(path.basename(copy.to).split('.')[0])).toBe(false);
        }
    });

    test('build-library.js --check passes', () => {
        const script = path.join(libraryRoot, 'scripts', 'build-library.js');
        const result = childProcess.spawnSync(process.execPath, [script, '--check'], {encoding: 'utf8'});
        expect(result.stderr).toBe('');
        expect(result.status).toBe(0);
    });

    test('library has the target counts', () => {
        expect(readIndex('sprites').length).toBeGreaterThanOrEqual(MIN_COUNTS.sprites);
        expect(readIndex('backdrops').length).toBeGreaterThanOrEqual(MIN_COUNTS.backdrops);
        expect(readIndex('sounds').length).toBeGreaterThanOrEqual(MIN_COUNTS.sounds);
    });

    test('default-project media is byte-identical to the library files', () => {
        const names = fs.readdirSync(defaultProject)
            .filter(name => MEDIA_EXTENSIONS.has(path.extname(name).toLowerCase()));
        expect(names.length).toBeGreaterThan(0);
        for (const name of names) {
            const bytes = sourceBytesFor(name, built);
            expect(bytes).not.toBeNull();
            expect(fs.readFileSync(path.join(defaultProject, name)).equals(bytes)).toBe(true);
        }
    });
});
