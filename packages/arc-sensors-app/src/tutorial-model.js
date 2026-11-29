// Arrow Sensors Junior standalone tutorial page: the URL is the only input (deck, step, lang).

const LANGUAGES = ['en', 'es', 'fr', 'ru'];

const normalizeLanguage = lang => (LANGUAGES.indexOf(lang) === -1 ? 'en' : lang);

// Each language's own name, for the language picker.
const LANGUAGE_NAMES = {en: 'English', es: 'Español', fr: 'Français', ru: 'Русский'};

// The browser's language ("es-MX") as one of the four, or English.
const detectLanguage = navigatorLanguage => normalizeLanguage(String(navigatorLanguage || '').slice(0, 2).toLowerCase());

// A step number from the URL, as a whole number between 1 and total (1 when it is missing or not a number).
const clampStep = (value, total) => {
    const n = parseInt(value, 10);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(n, Math.max(total, 1));
};

/**
 * @param {string} search location.search
 * @param {string[]} deckIds the ids of the decks that exist
 * @param {function(string): number} stepCount number of steps in a deck
 * @param {string} [defaultLang] language when the URL has none
 * @returns {{deck: (string|null), step: number, lang: string}} deck is null when missing or unknown
 */
const parseParams = (search, deckIds, stepCount, defaultLang) => {
    const params = new URLSearchParams(search);
    const requested = params.get('deck');
    const deck = deckIds.indexOf(requested) === -1 ? null : requested;
    const lang = normalizeLanguage(params.get('lang') || defaultLang);
    return {deck, step: deck ? clampStep(params.get('step'), stepCount(deck)) : 1, lang};
};

const buildSearch = (deck, step, lang) => `?deck=${encodeURIComponent(deck)}&step=${step}&lang=${lang}`;

// "Step {step} of {total}" with its values filled in.
const fill = (template, values) => String(template).replace(/\{(\w+)\}/g, (all, key) => (
    Object.prototype.hasOwnProperty.call(values, key) ? values[key] : all
));

module.exports = {LANGUAGES, LANGUAGE_NAMES, detectLanguage, normalizeLanguage, clampStep, parseParams, buildSearch, fill};
