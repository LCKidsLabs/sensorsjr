import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const defaultProjectDir = path.resolve(__dirname, '../../src/lib/default-project');
const library = path.resolve(__dirname, '../../../arc-library');

const STANDING = '38fc42858ba877b1a2edd5614264cbc7';
const BACKDROP = '828487a219b08b21fb7e60c049b28d64';
const BEEP = '105a3912842938bd11c7213942737619';
const UPSTREAM = [
    '0fb9be3e8397c983338cb71dc84d0b25',
    '83a9787d4cb6f3b7632b4ddfebf74367',
    '83c36d806dc92327b9e7049a565c6bff',
    'bcf454acf82e4504149f7ffe07081dbc',
    'cd21514d0531fdffb22204e0ec5ed84a',
    '373aad46a05f3ffbeecac8ef4f06b8f7'
];

const md5 = buffer => crypto.createHash('md5').update(buffer)
    .digest('hex');

const assetFiles = fs.readdirSync(defaultProjectDir).filter(name => /\.(svg|wav)$/.test(name));

describe('Arrow Sensors Junior default project assets', () => {
    test('the default project has exactly the three expected assets', () => {
        expect([...assetFiles].sort()).toEqual([`${BEEP}.wav`, `${STANDING}.svg`, `${BACKDROP}.svg`].sort());
    });

    test.each(assetFiles)('%s is named by its md5', name => {
        const bytes = fs.readFileSync(path.join(defaultProjectDir, name));
        expect(path.parse(name).name).toBe(md5(bytes));
    });

    test.each([
        ['mascots/spaceman-standing.svg', STANDING, 'svg'],
        ['media/backdrops/space-plain.svg', BACKDROP, 'svg'],
        ['media/sounds/beep.wav', BEEP, 'wav']
    ])('%s is copied byte for byte', (source, id, ext) => {
        const original = fs.readFileSync(path.join(library, source));
        expect(md5(original)).toBe(id);
        const copy = fs.readFileSync(path.join(defaultProjectDir, `${id}.${ext}`));
        expect(copy.equals(original)).toBe(true);
    });

    test('no upstream md5 is used by the files or the project data', () => {
        const projectData = fs.readFileSync(path.join(defaultProjectDir, 'project-data.ts'), 'utf8');
        const index = fs.readFileSync(path.join(defaultProjectDir, 'index.ts'), 'utf8');
        UPSTREAM.forEach(id => {
            expect(assetFiles.some(name => name.startsWith(id))).toBe(false);
            expect(projectData).not.toContain(id);
            expect(index).not.toContain(id);
        });
    });
});
