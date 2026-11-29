// Arrow Sensors Junior: opens the tutorial the learner is on in its own window (tutorial.html, same origin).

const LANGUAGES = ['en', 'es', 'fr', 'ru'];
const WINDOW_NAME = 'arc-tutorials';
const WINDOW_FEATURES = 'popup,width=520,height=760';

// The editor's locale to one the standalone page has strings for (es-419 is Spanish).
const standaloneLanguage = locale => {
    const base = String(locale || 'en').toLowerCase()
        .split('-')[0];
    return LANGUAGES.indexOf(base) === -1 ? 'en' : base;
};

/**
 * @param {string} deckId deck urlId
 * @param {number} step 1-based step
 * @param {string} locale the editor's locale
 * @param {string} [base] page the relative URL resolves against (default: the current page)
 * @returns {string} the standalone tutorial page URL
 */
const standaloneUrl = (deckId, step, locale, base) => {
    const url = new URL('tutorial.html', base || window.location.href);
    url.search = `?deck=${encodeURIComponent(deckId)}&step=${step}&lang=${standaloneLanguage(locale)}`;
    return url.href;
};

/**
 * Opens the pop-up, then a new tab, then a synthetic link click, stopping at the first that works.
 * The first call must not pass `noopener`: it would make window.open return null.
 * @param {string} url the page to open
 * @returns {boolean} true if a window opened (or the link click was made)
 */
const openStandalone = url => {
    let w = window.open(url, WINDOW_NAME, WINDOW_FEATURES);
    if (!w) w = window.open(url, '_blank');
    if (!w) {
        const a = document.createElement('a');
        a.href = url;
        a.target = '_blank';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }
    return Boolean(w);
};

export {
    openStandalone,
    standaloneLanguage,
    standaloneUrl
};
