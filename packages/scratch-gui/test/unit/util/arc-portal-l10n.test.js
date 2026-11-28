import portal from '../../../src/lib/arc-l10n/portal.json';
import {withArcMessages} from '../../../src/lib/arc-l10n';

const LANGUAGES = ['en', 'es', 'fr', 'ru'];
const PLACEHOLDER = /\{\w+\}/g;
const placeholders = text => (text.match(PLACEHOLDER) || []).sort();

describe('arc-l10n portal.json', () => {
    test('has en, es, fr and ru', () => {
        expect(Object.keys(portal).sort()).toEqual(LANGUAGES.slice().sort());
    });

    test('every language has exactly the keys of en, which are the three menu ids', () => {
        const keys = Object.keys(portal.en).sort();
        expect(keys).toEqual([
            'arcPortal.menu.open',
            'arcPortal.menu.signOut',
            'arcPortal.menu.signedInAs'
        ]);
        LANGUAGES.forEach(language => {
            expect(Object.keys(portal[language]).sort()).toEqual(keys);
        });
    });

    test('no value is empty and placeholders match en', () => {
        Object.keys(portal.en).forEach(key => {
            LANGUAGES.forEach(language => {
                const text = portal[language][key];
                expect(typeof text).toBe('string');
                expect(text.trim()).not.toBe('');
                expect(placeholders(text)).toEqual(placeholders(portal.en[key]));
            });
        });
    });

    test('is merged into the editor messages', () => {
        const merged = withArcMessages({en: {}, es: {}, fr: {}, ru: {}});
        LANGUAGES.forEach(language => {
            expect(merged[language]['arcPortal.menu.signedInAs']).toBe(portal[language]['arcPortal.menu.signedInAs']);
        });
    });
});
