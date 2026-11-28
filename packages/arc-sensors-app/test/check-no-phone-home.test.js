const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync} = require('child_process');

const script = path.resolve(__dirname, '../scripts/check-no-phone-home.js');

const run = (dir, allowlist) => {
    const allowFile = path.join(dir, '..', `${path.basename(dir)}-allow.json`);
    fs.writeFileSync(allowFile, JSON.stringify(allowlist));
    return spawnSync(process.execPath, [script, dir, allowFile], {encoding: 'utf8'});
};

describe('check-no-phone-home', () => {
    let root;
    let dir;

    beforeEach(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-scan-'));
        dir = path.join(root, 'build');
        fs.mkdirSync(path.join(dir, 'chunks'), {recursive: true});
    });

    afterEach(() => {
        fs.rmSync(root, {recursive: true, force: true});
    });

    test('a hit exits 1 and names file and pattern', () => {
        fs.writeFileSync(path.join(dir, 'chunks', 'a.js'), 'fetch("https://Scratch.MIT.edu/x")');
        const result = run(dir, []);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('chunks/a.js: scratch.mit.edu');
    });

    test('an allowlisted hit exits 0', () => {
        fs.writeFileSync(path.join(dir, 'chunks', 'a.js'), '/* see vimeo license */');
        const result = run(dir, [{file: 'chunks/*.js', pattern: 'vimeo', reason: 'license text'}]);
        expect(result.status).toBe(0);
    });

    test('source maps and binary extensions are skipped', () => {
        fs.writeFileSync(path.join(dir, 'chunks', 'a.js.map'), 'wistia');
        fs.writeFileSync(path.join(dir, 'a.wasm'), 'wistia');
        expect(run(dir, []).status).toBe(0);
    });

    test('a clean tree exits 0', () => {
        fs.writeFileSync(path.join(dir, 'index.html'), '<title>Arrow Sensors Junior</title>');
        expect(run(dir, []).status).toBe(0);
    });
});
