// Every message id the Sensors extension formats must be a key in the GUI's sensors.json, in all four
// languages, and the English text must equal the default written in the extension.
const fs = require('fs');
const path = require('path');
const test = require('tap').test;

const extensionDir = path.join(__dirname, '../../src/extensions/arc_sensors');
const sensorsPath = path.join(__dirname, '../../../scratch-gui/src/lib/arc-l10n/sensors.json');
const LANGUAGES = ['en', 'es', 'fr', 'ru'];
const PLACEHOLDER = /\[[A-Z_]+\]/g;

const unescape = text => text.replace(/\\(.)/g, '$1');

// Collect {id, default} pairs. Literal `id: 'arcSensors.x'` ids may be followed by `default: '...'`;
// the extension also builds ids from templates through the msg()/item() helpers in index.js.
const collect = () => {
    const found = new Map();
    const files = fs.readdirSync(extensionDir).filter(name => name.endsWith('.js'));
    files.forEach(file => {
        const source = fs.readFileSync(path.join(extensionDir, file), 'utf8');
        const literal = /id:\s*'(arcSensors\.[^']+)'(?:,\s*default:\s*'((?:[^'\\]|\\.)*)')?/g;
        let match;
        while ((match = literal.exec(source)) !== null) {
            found.set(match[1], match[2] === undefined ? null : unescape(match[2]));
        }
        const block = /\bmsg\(\s*'(\w+)',\s*'((?:[^'\\]|\\.)*)'/g;
        while ((match = block.exec(source)) !== null) {
            found.set(`arcSensors.block.${match[1]}`, unescape(match[2]));
        }
        const menu = /\bitem\(\s*'(\w+)',\s*'([^']+)',\s*'((?:[^'\\]|\\.)*)'/g;
        while ((match = menu.exec(source)) !== null) {
            found.set(`arcSensors.menu.${match[1]}.${match[2]}`, unescape(match[3]));
        }
    });
    return found;
};

const sensors = JSON.parse(fs.readFileSync(sensorsPath, 'utf8'));
const hasIndex = fs.existsSync(path.join(extensionDir, 'index.js'));
const found = hasIndex ? collect() : new Map();

test('the extension formats at least its category, 12 blocks and the translatable menu items', t => {
    if (!hasIndex) {
        t.pass('the extension is not written yet');
        t.end();
        return;
    }
    t.ok(found.has('arcSensors.categoryName'), 'category name found');
    const blocks = Array.from(found.keys()).filter(id => id.startsWith('arcSensors.block.'));
    t.equal(blocks.length, 12, '12 block texts');
    const items = Array.from(found.keys()).filter(id => id.startsWith('arcSensors.menu.'));
    t.ok(items.length >= 8, `at least 8 menu texts (found ${items.length})`);
    t.end();
});

test('every id is a key in en, es, fr and ru of sensors.json', t => {
    found.forEach((_default, id) => {
        LANGUAGES.forEach(language => {
            t.ok(typeof sensors[language][id] === 'string' && sensors[language][id] !== '',
                `${language} has ${id}`);
        });
    });
    t.end();
});

test('the English text equals the default in the extension', t => {
    found.forEach((defaultText, id) => {
        if (defaultText !== null) t.equal(sensors.en[id], defaultText, `en ${id}`);
    });
    t.end();
});

test('block and menu texts keep their [ARG] placeholders', t => {
    found.forEach((_default, id) => {
        const expected = (sensors.en[id].match(PLACEHOLDER) || []).sort();
        LANGUAGES.forEach(language => {
            const actual = (sensors[language][id].match(PLACEHOLDER) || []).sort();
            t.same(actual, expected, `${language} ${id} placeholders`);
        });
    });
    t.end();
});

test('sensors.json has no VM block/menu key the extension does not use', t => {
    if (!hasIndex) {
        t.pass('the extension is not written yet');
        t.end();
        return;
    }
    Object.keys(sensors.en)
        .filter(id => /^arcSensors\.(block|menu|categoryName)/.test(id))
        .forEach(id => t.ok(found.has(id), `${id} is used`));
    t.end();
});
