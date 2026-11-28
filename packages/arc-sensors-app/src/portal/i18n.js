/*
 * App i18n: flat JSON per language, {name} placeholders, English fallback.
 */
const LOCALES = {
    en: require('../i18n/en.json'),
    es: require('../i18n/es.json'),
    fr: require('../i18n/fr.json'),
    ru: require('../i18n/ru.json')
};

const baseLanguage = locale => {
    const base = String(locale || 'en').toLowerCase()
        .split(/[-_]/)[0];
    return LOCALES[base] ? base : 'en';
};

const createI18n = locale => {
    const table = LOCALES[baseLanguage(locale)];
    return (key, vars) => {
        let text = table[key];
        if (typeof text !== 'string') text = LOCALES.en[key];
        if (typeof text !== 'string') text = key;
        if (vars) {
            text = text.replace(/\{(\w+)\}/g, (match, name) => (
                Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match
            ));
        }
        return text;
    };
};

module.exports = {LOCALES, baseLanguage, createI18n};
