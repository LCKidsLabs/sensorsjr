const {parseHash, dropHash} = require('../src/portal/hash');

describe('parseHash', () => {
    test('share token of exactly 22 url-safe characters', () => {
        const token = 'AbCdEfGhIjKlMnOpQrSt_-';
        expect(parseHash(`#${token}`)).toEqual({type: 'share', token});
        expect(parseHash(token)).toEqual({type: 'share', token});
    });

    test('wrong-length or bad-character tokens are ignored', () => {
        expect(parseHash('#AbCdEfGhIjKlMnOpQrSt_')).toEqual({type: 'none'});
        expect(parseHash('#AbCdEfGhIjKlMnOpQrSt_-x')).toEqual({type: 'none'});
        expect(parseHash('#AbCdEfGhIjKlMnOpQrSt_!')).toEqual({type: 'none'});
    });

    test('view routes with a GUID in any case', () => {
        const id = '0190A1B2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';
        ['teaching', 'family', 'handin'].forEach(kind => {
            expect(parseHash(`#view/${kind}/${id}`)).toEqual({type: 'view', kind, id});
        });
    });

    test('unknown kinds, bad GUIDs, empty and non-strings are none', () => {
        expect(parseHash('#view/other/0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b')).toEqual({type: 'none'});
        expect(parseHash('#view/teaching/not-a-guid')).toEqual({type: 'none'});
        expect(parseHash('#view/teaching/0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b/x')).toEqual({type: 'none'});
        expect(parseHash('')).toEqual({type: 'none'});
        expect(parseHash('#')).toEqual({type: 'none'});
        expect(parseHash('#something')).toEqual({type: 'none'});
        expect(parseHash(undefined)).toEqual({type: 'none'});
    });
});

describe('dropHash', () => {
    test('replaces the URL with pathname and search only', () => {
        const calls = [];
        const history = {replaceState: (...args) => calls.push(args)};
        dropHash(history, {pathname: '/editor/', search: '?a=1', hash: '#x'});
        expect(calls).toEqual([[null, '', '/editor/?a=1']]);
    });
});
