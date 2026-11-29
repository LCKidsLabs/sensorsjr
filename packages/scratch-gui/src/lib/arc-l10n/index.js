// Arrow Sensors Junior: our own messages (tutorial decks, library tags, default project) that upstream's
// locale files do not have. en/es/fr/ru are translated; every other locale falls back to defaultMessage.
import decks from './decks.json';
import library from './library.json';
import defaultProject from './default-project.json';
import sensors from './sensors.json';
import portal from './portal.json';
import tutorial from './tutorial.json';

const sources = [decks, library, defaultProject, sensors, portal, tutorial];

// Locale in the editor's message table -> the language in our JSON files.
const LANGUAGE_FOR_LOCALE = {
    'en': 'en',
    'es': 'es',
    'es-419': 'es',
    'fr': 'fr',
    'ru': 'ru'
};

/**
 * @param {Object<string, Object<string, string>>} messagesByLocale - {locale: {messageId: text}}
 * @returns {Object<string, Object<string, string>>} a new object with our messages added per locale.
 */
const withArcMessages = messagesByLocale => {
    const result = {};
    Object.keys(messagesByLocale).forEach(locale => {
        const messages = Object.assign({}, messagesByLocale[locale]);
        if (Object.prototype.hasOwnProperty.call(LANGUAGE_FOR_LOCALE, locale)) {
            const language = LANGUAGE_FOR_LOCALE[locale];
            sources.forEach(source => Object.assign(messages, source[language]));
        }
        result[locale] = messages;
    });
    return result;
};

export {
    withArcMessages
};
