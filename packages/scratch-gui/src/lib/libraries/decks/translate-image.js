/**
 * @file
 * Utility functions for handling tutorial images in multiple languages.
 * Arrow Sensors Junior bundles en, es, fr and ru; any other locale falls back to en.
 */

import {enImages, esImages, frImages, ruImages} from './arc-steps.js';

const imagesByLocale = {
    'en': enImages,
    'es': esImages,
    'es-419': esImages,
    'fr': frImages,
    'ru': ruImages
};

/**
 * Nothing to load: every locale's images are bundled. Kept so existing callers keep working.
 * @returns {void}
 */
const loadImageData = () => {};

/**
 * Return image data for tutorials based on locale (default: en)
 * @param {string} imageId key in the images object, or id string.
 * @param {string} locale requested locale
 * @returns {string} image
 */
const translateImage = (imageId, locale) => {
    const images = Object.prototype.hasOwnProperty.call(imagesByLocale, locale) ? imagesByLocale[locale] : enImages;
    if (Object.prototype.hasOwnProperty.call(images, imageId)) return images[imageId];
    return enImages[imageId];
};

export {
    loadImageData,
    translateImage
};
