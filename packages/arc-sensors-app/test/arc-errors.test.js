const {CODES, errorKey, friendlyError} = require('../src/portal/errors');
const {createI18n, LOCALES} = require('../src/portal/i18n');

describe('errors', () => {
    test('every section 6 code maps to a key that exists in all locales', () => {
        CODES.forEach(code => {
            const key = errorKey({status: 400, code});
            expect(key).toBe(`arcPortal.error.${code}`);
            Object.keys(LOCALES).forEach(lang => expect(LOCALES[lang][key]).toBeTruthy());
        });
    });

    test('network, unknown and codeless errors', () => {
        expect(errorKey({status: 0, code: null})).toBe('arcPortal.error.network');
        expect(errorKey({status: 500, code: null})).toBe('arcPortal.error.unknown');
        expect(errorKey({status: 400, code: 'somethingNew'})).toBe('arcPortal.error.unknown');
        expect(errorKey(null)).toBe('arcPortal.error.unknown');
        expect(errorKey(undefined)).toBe('arcPortal.error.unknown');
    });

    test('friendlyError returns the translated text', () => {
        const en = createI18n('en');
        expect(friendlyError({status: 413, code: 'assetTooLarge'}, en)).toBe('A costume or sound is larger than 10 MB. Use a smaller file.');
        expect(friendlyError({status: 409, code: 'assetQuotaReached'}, en)).toContain('(250 MB)');
        expect(friendlyError({status: 413, code: 'projectTooLarge'}, en)).toBe('This project is too large to save (8 MB).');
        expect(friendlyError({status: 404, code: 'shareNotFound'}, createI18n('fr'))).toBe('Ce lien de partage est désactivé ou n’existe pas.');
    });
});
