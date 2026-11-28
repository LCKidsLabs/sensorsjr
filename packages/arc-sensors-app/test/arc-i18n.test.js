const {createI18n, baseLanguage, LOCALES} = require('../src/portal/i18n');

const placeholders = text => (String(text).match(/\{\w+\}/g) || []).sort();

describe('i18n', () => {
    test('all four files have identical key sets and the same placeholders', () => {
        const enKeys = Object.keys(LOCALES.en).sort();
        ['es', 'fr', 'ru'].forEach(lang => {
            expect(Object.keys(LOCALES[lang]).sort()).toEqual(enKeys);
        });
        enKeys.forEach(key => {
            ['es', 'fr', 'ru'].forEach(lang => {
                expect(typeof LOCALES[lang][key]).toBe('string');
                expect(LOCALES[lang][key].length).toBeGreaterThan(0);
                expect(placeholders(LOCALES[lang][key])).toEqual(placeholders(LOCALES.en[key]));
            });
        });
    });

    test('every key is prefixed arcPortal.', () => {
        Object.keys(LOCALES.en).forEach(key => expect(key.startsWith('arcPortal.')).toBe(true));
    });

    test('English keeps the literal sign-in title', () => {
        expect(LOCALES.en['arcPortal.gate.signedOut.title']).toBe('Sign in to use the editor');
    });

    test('baseLanguage reduces regions and falls back to en', () => {
        expect(baseLanguage('es-419')).toBe('es');
        expect(baseLanguage('pt-BR')).toBe('en');
        expect(baseLanguage('FR')).toBe('fr');
        expect(baseLanguage(undefined)).toBe('en');
    });

    test('t substitutes placeholders and falls back to English then the key', () => {
        const t = createI18n('es-419');
        expect(t('arcPortal.view.banner', {name: 'Robot'})).toContain('Robot');
        expect(t('arcPortal.view.banner', {name: 'Robot'})).not.toContain('{name}');
        expect(createI18n('en')('arcPortal.open.saved', {date: 'today'})).toBe('Saved today');
        expect(createI18n('de')('arcPortal.save.saved')).toBe('Saved');
        expect(createI18n('en')('arcPortal.nope')).toBe('arcPortal.nope');
        expect(createI18n('en')('arcPortal.open.saved')).toBe('Saved {date}');
    });
});
