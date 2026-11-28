const {DEFAULT_PORTAL_BASE, resolvePortalBase, editorUrl} = require('../src/portal/config');

const loc = (hostname, search) => ({hostname, search});

describe('config', () => {
    test('default base', () => {
        expect(DEFAULT_PORTAL_BASE).toBe('https://arrowcircuits.com');
        expect(resolvePortalBase(loc('sensorsjr.arrowcircuits.com', ''))).toBe(DEFAULT_PORTAL_BASE);
    });

    test('override honoured on localhost and 127.0.0.1', () => {
        expect(resolvePortalBase(loc('localhost', '?portal=https://localhost:5001'))).toBe('https://localhost:5001');
        expect(resolvePortalBase(loc('127.0.0.1', '?x=1&portal=http%3A%2F%2F127.0.0.1%3A5000'))).toBe('http://127.0.0.1:5000');
    });

    test('override ignored on any other host', () => {
        expect(resolvePortalBase(loc('sensorsjr.arrowcircuits.com', '?portal=https://evil.test'))).toBe(DEFAULT_PORTAL_BASE);
        expect(resolvePortalBase(loc('evil.test', '?portal=https://evil.test'))).toBe(DEFAULT_PORTAL_BASE);
        expect(resolvePortalBase(loc('localhost.evil.test', '?portal=https://evil.test'))).toBe(DEFAULT_PORTAL_BASE);
    });

    test('bad overrides on localhost fall back to the default', () => {
        ['?portal=', '?portal=notaurl', '?portal=javascript:alert(1)', '?portal=ftp://x.test',
            '?portal=https://x.test/path', '?portal=https://x.test/?a=1', '?portal=https://x.test/%23h'].forEach(search => {
            expect(resolvePortalBase(loc('localhost', search))).toBe(DEFAULT_PORTAL_BASE);
        });
        expect(resolvePortalBase(null)).toBe(DEFAULT_PORTAL_BASE);
    });

    test('editorUrl is origin plus pathname', () => {
        expect(editorUrl({origin: 'https://s.test', pathname: '/ed/', search: '?a=1', hash: '#x'})).toBe('https://s.test/ed/');
    });
});
