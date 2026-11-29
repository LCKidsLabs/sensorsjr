/**
 * @file
 * Utility functions to return json corresponding to default empty assets.
 */

// The blank costume and silent sound that Paint, "new backdrop" and the paint-a-sprite button start from.
// Both are original to this editor. They are cached with the default project (see default-project/index.ts)
// under their md5, so every store resolves them; the library does not ship them. The ids are the md5 of
// the bytes below (checked by test/unit/arc-empty-assets.test.js).
const EMPTY_COSTUME_ID = '14bd56abc0a7bc362158325ecdd453ff';
const EMPTY_COSTUME_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2" viewBox="0 0 2 2"></svg>\n';
const EMPTY_SOUND_ID = 'e12e12d3dde1fabc16278d3f4f91bb1b';
const EMPTY_SOUND_SAMPLES = 258;
const EMPTY_SOUND_RATE = 11025;

/**
 * The silent sound as a 16-bit mono PCM WAV file.
 * @returns {Uint8Array} the file's bytes
 */
const emptySoundWav = () => {
    const dataBytes = EMPTY_SOUND_SAMPLES * 2;
    const bytes = new Uint8Array(44 + dataBytes);
    const view = new DataView(bytes.buffer);
    const tag = (offset, text) => {
        for (let i = 0; i < text.length; i++) bytes[offset + i] = text.charCodeAt(i);
    };
    tag(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    tag(8, 'WAVE');
    tag(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, EMPTY_SOUND_RATE, true);
    view.setUint32(28, EMPTY_SOUND_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    tag(36, 'data');
    view.setUint32(40, dataBytes, true);
    return bytes;
};

/**
 * Generate a blank costume object for vm.addCostume with the provided name.
 * @param {string} name the name to use for the costume, caller should localize
 * @returns {object} vm costume object
 */
const emptyCostume = name => ({
    name: name,
    md5: `${EMPTY_COSTUME_ID}.svg`,
    rotationCenterX: 0,
    rotationCenterY: 0,
    bitmapResolution: 1,
    skinId: null
});

/**
 * Generate a new empty sprite. The caller should provide localized versions of the
 * default names.
 * @param {string} name the name to use for the sprite
 * @param {string} soundName the name to use for the default sound
 * @param {string} costumeName the name to use for the default costume
 * @returns {object} object expected by vm.addSprite
 */
const emptySprite = (name, soundName, costumeName) => ({
    objName: name,
    sounds: [
        {
            soundName: soundName,
            soundID: -1,
            md5: `${EMPTY_SOUND_ID}.wav`,
            sampleCount: EMPTY_SOUND_SAMPLES,
            rate: EMPTY_SOUND_RATE,
            format: ''
        }
    ],
    costumes: [
        {
            costumeName: costumeName,
            baseLayerID: -1,
            baseLayerMD5: `${EMPTY_COSTUME_ID}.svg`,
            bitmapResolution: 1,
            rotationCenterX: 0,
            rotationCenterY: 0
        }
    ],
    currentCostumeIndex: 0,
    scratchX: 36,
    scratchY: 28,
    scale: 1,
    direction: 90,
    rotationStyle: 'normal',
    isDraggable: false,
    visible: true,
    spriteInfo: {}
});

export {
    EMPTY_COSTUME_ID,
    EMPTY_COSTUME_SVG,
    EMPTY_SOUND_ID,
    emptySoundWav,
    emptyCostume,
    emptySprite
};
