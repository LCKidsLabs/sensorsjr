/**
 * @file
 * Arrow Sensors: no bundled tutorial screenshots. Kept so existing imports keep working.
 */

/**
 * Nothing to load: there are no per-locale tutorial images.
 * @returns {void}
 */
const loadImageData = () => {};

/**
 * Return the image id unchanged (no image data is bundled).
 * @param {string} imageId image id string.
 * @returns {string} the same id.
 */
const translateImage = imageId => imageId;

export {
    loadImageData,
    translateImage
};
