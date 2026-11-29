import crypto from 'crypto';
import {
    EMPTY_COSTUME_ID, EMPTY_COSTUME_SVG, EMPTY_SOUND_ID, emptySoundWav, emptyCostume, emptySprite
} from '../../src/lib/empty-assets';

const md5 = bytes => crypto.createHash('md5').update(bytes)
    .digest('hex');

// Upstream Scratch's blank costume and pop sound, which the library may not ship.
const UPSTREAM = ['cd21514d0531fdffb22204e0ec5ed84a', '83a9787d4cb6f3b7632b4ddfebf74367'];

describe('Arrow Sensors Junior blank assets (Paint, new backdrop)', () => {
    test('the ids are the md5 of the bytes', () => {
        expect(md5(Buffer.from(EMPTY_COSTUME_SVG, 'utf8'))).toBe(EMPTY_COSTUME_ID);
        expect(md5(Buffer.from(emptySoundWav()))).toBe(EMPTY_SOUND_ID);
    });

    test('the silent sound is a valid 11025 Hz, 258 sample PCM WAV', () => {
        const wav = Buffer.from(emptySoundWav());
        expect(wav.toString('latin1', 0, 4)).toBe('RIFF');
        expect(wav.toString('latin1', 8, 12)).toBe('WAVE');
        expect(wav.readUInt32LE(24)).toBe(11025);
        expect(wav.readUInt32LE(40) / 2).toBe(258);
        expect(wav.length).toBe(44 + (258 * 2));
        expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
    });

    test('new blank sprites and costumes point at those assets, never at upstream ids', () => {
        const sprite = emptySprite('Sprite1', 'pop', 'costume1');
        expect(sprite.costumes[0].baseLayerMD5).toBe(`${EMPTY_COSTUME_ID}.svg`);
        expect(sprite.sounds[0].md5).toBe(`${EMPTY_SOUND_ID}.wav`);
        expect(emptyCostume('backdrop1').md5).toBe(`${EMPTY_COSTUME_ID}.svg`);
        const json = JSON.stringify([sprite, emptyCostume('x'), EMPTY_COSTUME_ID, EMPTY_SOUND_ID]);
        UPSTREAM.forEach(id => expect(json).not.toContain(id));
    });
});
