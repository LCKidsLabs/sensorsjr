const {parseParams, clampStep, buildSearch, fill, normalizeLanguage} = require('../src/tutorial-model');

const ids = ['getStarted', 'trafficLight'];
const count = id => (id === 'trafficLight' ? 14 : 5);

describe('parseParams', () => {
    test('reads deck, step and language', () => {
        expect(parseParams('?deck=trafficLight&step=3&lang=es', ids, count))
            .toEqual({deck: 'trafficLight', step: 3, lang: 'es'});
    });

    test('step 999 is the last step and step 0 or junk is the first', () => {
        expect(parseParams('?deck=trafficLight&step=999', ids, count).step).toBe(14);
        expect(parseParams('?deck=trafficLight&step=0', ids, count).step).toBe(1);
        expect(parseParams('?deck=trafficLight&step=-4', ids, count).step).toBe(1);
        expect(parseParams('?deck=trafficLight&step=x', ids, count).step).toBe(1);
        expect(parseParams('?deck=trafficLight', ids, count).step).toBe(1);
    });

    test('an unknown or missing deck is null', () => {
        expect(parseParams('?deck=nope&step=2', ids, count).deck).toBeNull();
        expect(parseParams('', ids, count).deck).toBeNull();
    });

    test('language defaults to the given one, then English, and only the four are accepted', () => {
        expect(parseParams('?deck=getStarted', ids, count, 'fr').lang).toBe('fr');
        expect(parseParams('?deck=getStarted', ids, count).lang).toBe('en');
        expect(parseParams('?deck=getStarted&lang=de', ids, count).lang).toBe('en');
        expect(normalizeLanguage('ru')).toBe('ru');
    });
});

describe('helpers', () => {
    test('clampStep never goes below 1, even for an empty deck', () => {
        expect(clampStep('5', 0)).toBe(1);
        expect(clampStep('2', 3)).toBe(2);
    });

    test('buildSearch and fill', () => {
        expect(buildSearch('getStarted', 2, 'en')).toBe('?deck=getStarted&step=2&lang=en');
        expect(fill('Step {step} of {total}', {step: 3, total: 8})).toBe('Step 3 of 8');
        expect(fill('Step {x}', {})).toBe('Step {x}');
    });
});

describe('language picker', () => {
    const {LANGUAGES, LANGUAGE_NAMES, detectLanguage} = require('../src/tutorial-model');

    test('every language has its own name', () => {
        expect(LANGUAGES.map(l => LANGUAGE_NAMES[l])).toEqual(['English', 'Español', 'Français', 'Русский']);
    });

    test('the browser language picks one of the four, else English', () => {
        expect(detectLanguage('es-MX')).toBe('es');
        expect(detectLanguage('FR')).toBe('fr');
        expect(detectLanguage('ru-RU')).toBe('ru');
        expect(detectLanguage('de-DE')).toBe('en');
        expect(detectLanguage(undefined)).toBe('en');
    });

    test('?lang beats the browser default', () => {
        expect(parseParams('?deck=getStarted&lang=fr', ids, count, detectLanguage('es')).lang).toBe('fr');
        expect(parseParams('?deck=getStarted', ids, count, detectLanguage('es')).lang).toBe('es');
    });
});
