import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const defaultProjectDir = path.resolve(__dirname, '../../src/lib/default-project');
const mascot = path.resolve(__dirname, '../../../arc-library/mascots/spaceman-standing.svg');

const md5 = buffer => crypto.createHash('md5').update(buffer)
    .digest('hex');

const assetFiles = fs.readdirSync(defaultProjectDir).filter(name => /\.(svg|wav)$/.test(name));

describe('Arrow Sensors default project assets', () => {
    test('there are assets to check', () => {
        expect(assetFiles.length).toBeGreaterThan(0);
    });

    test.each(assetFiles)('%s is named by its md5', name => {
        const bytes = fs.readFileSync(path.join(defaultProjectDir, name));
        expect(path.parse(name).name).toBe(md5(bytes));
    });

    test('the spaceman copy equals the arc-library mascot byte for byte', () => {
        const original = fs.readFileSync(mascot);
        const copy = path.join(defaultProjectDir, `${md5(original)}.svg`);
        expect(fs.existsSync(copy)).toBe(true);
        expect(fs.readFileSync(copy).equals(original)).toBe(true);
    });
});
