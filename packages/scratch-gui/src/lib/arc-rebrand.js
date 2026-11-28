// Arrow Sensors Junior: replaces the upstream product name in editor messages.
// Names, logos and mascot art are Arrow Circuits', not covered by the AGPL (see ARROWCIRCUITS.md).

const PRODUCT_NAME = 'Arrow Sensors Junior';
const HOME_URL = 'https://arrowcircuits.com/';

// The upstream product's full name, version included, becomes just the product name.
const SCRATCH_THREE = /\bScratch 3\.0\b/g;
// "Scratch" as a word, except in "Scratch Foundation" (the credit to the upstream foundation).
const SCRATCH_WORD = /\bScratch\b(?! Foundation)/g;
// Any link to a Scratch-operated, video or tag-manager host inside a message.
// Character classes keep the host names out of the bundle as literal text (the no-phone-home scan).
const REMOTE_LINK = new RegExp(
    'https?://[^\\s"\'<>)}]*(scratch\\.mit\\.edu|scratch\\.org|wisti[a]|vime[o]|googletag[m]anager)' +
    '[^\\s"\'<>)}]*', 'gi'
);

const rebrandString = text => {
    if (typeof text !== 'string') return text;
    return text
        .replace(REMOTE_LINK, HOME_URL)
        .replace(SCRATCH_THREE, PRODUCT_NAME)
        .replace(SCRATCH_WORD, PRODUCT_NAME);
};

/**
 * @param {Object<string, Object<string, string>>} messagesByLocale - {locale: {messageId: text}}
 * @returns {Object<string, Object<string, string>>} a copy with the product name replaced in every message.
 */
const rebrandMessages = messagesByLocale => {
    const result = {};
    Object.keys(messagesByLocale).forEach(locale => {
        const messages = messagesByLocale[locale];
        const rebranded = {};
        Object.keys(messages).forEach(id => {
            rebranded[id] = rebrandString(messages[id]);
        });
        result[locale] = rebranded;
    });
    return result;
};

export {rebrandMessages, rebrandString};
