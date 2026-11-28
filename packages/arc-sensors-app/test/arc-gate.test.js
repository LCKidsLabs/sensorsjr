const {gateModel, createGate} = require('../src/portal/gate');
const {createPortalClient} = require('../src/portal/arc-portal');
const {createI18n, LOCALES} = require('../src/portal/i18n');

const BASE = 'https://portal.test';
const client = createPortalClient({portalBase: BASE, fetch: () => Promise.reject(new Error('no network'))});
const href = 'https://sensors.test/ed/?a=1#AbCdEfGhIjKlMnOpQrSt_-';
const ctx = {
    href,
    editorUrl: 'https://sensors.test/ed/',
    loginUrl: client.loginUrl,
    registerUrl: client.registerUrl,
    logoutUrl: client.logoutUrl
};

describe('gateModel', () => {
    test('checking, loading: title only', () => {
        expect(gateModel('checking', ctx)).toEqual({titleKey: 'arcPortal.gate.checking.title', textKey: null, actions: []});
        expect(gateModel('loading', ctx)).toEqual({titleKey: 'arcPortal.gate.loading.title', textKey: null, actions: []});
    });

    test('signedOut links keep the hash in returnUrl', () => {
        const m = gateModel('signedOut', ctx);
        expect(m.titleKey).toBe('arcPortal.gate.signedOut.title');
        expect(m.actions).toEqual([
            {labelKey: 'arcPortal.gate.signIn', href: `${BASE}/Portal/Account/Login?returnUrl=${encodeURIComponent(href)}`, newTab: false},
            {labelKey: 'arcPortal.gate.createAccount', href: `${BASE}/Portal/Account/Register?returnUrl=${encodeURIComponent(href)}`, newTab: false}
        ]);
        expect(m.actions[0].href).toContain('%23AbCdEfGhIjKlMnOpQrSt_-');
    });

    test('unreachable offers retry', () => {
        expect(gateModel('unreachable', ctx).actions).toEqual([{labelKey: 'arcPortal.gate.retry', action: 'retry'}]);
    });

    test('expired opens a login in a new tab with no return', () => {
        expect(gateModel('expired', ctx).actions).toEqual([
            {labelKey: 'arcPortal.gate.signInNewTab', href: `${BASE}/Portal/Account/Login`, newTab: true},
            {labelKey: 'arcPortal.gate.retry', action: 'retry'}
        ]);
    });

    test('forbidden signs out back to the editor url without the hash', () => {
        const m = gateModel('forbidden', ctx);
        expect(m.textKey).toBeNull();
        expect(m.actions[0].href).toBe(`${BASE}/Portal/Account/Logout?returnUrl=${encodeURIComponent('https://sensors.test/ed/')}`);
    });

    test('viewDenied resumes through an action', () => {
        const m = gateModel('viewDenied', ctx);
        expect(m.actions).toEqual([{labelKey: 'arcPortal.gate.openMine', action: 'openMine'}]);
    });

    test('every key it names exists in every locale', () => {
        ['checking', 'signedOut', 'unreachable', 'expired', 'forbidden', 'loading', 'viewDenied'].forEach(mode => {
            const m = gateModel(mode, ctx);
            const keys = [m.titleKey, m.textKey].concat(m.actions.map(a => a.labelKey)).filter(Boolean);
            keys.forEach(k => Object.keys(LOCALES).forEach(l => expect(LOCALES[l][k]).toBeTruthy()));
        });
    });
});

// A tiny fake DOM, enough for createGate.
const fakeDocument = () => {
    const make = tag => {
        const node = {
            tagName: tag, children: [], parentNode: null, attrs: {}, className: '', textContent: '',
            get firstChild () {
                return node.children[0] || null;
            },
            appendChild (c) {
                c.parentNode = node;
                node.children.push(c);
                return c;
            },
            removeChild (c) {
                node.children = node.children.filter(x => x !== c);
                c.parentNode = null;
            },
            setAttribute (k, v) {
                node.attrs[k] = v;
            }
        };
        return node;
    };
    return {body: make('body'), createElement: make};
};

const find = (node, pred, out = []) => {
    if (pred(node)) out.push(node);
    node.children.forEach(c => find(c, pred, out));
    return out;
};

describe('createGate', () => {
    const location = {href, origin: 'https://sensors.test', pathname: '/ed/'};
    const build = () => {
        const document = fakeDocument();
        const c = createPortalClient({portalBase: BASE, fetch: () => Promise.reject(new Error('x'))});
        c.refresh = jest.fn(() => Promise.resolve());
        const gate = createGate({document, t: createI18n('en'), client: c, location});
        return {document, gate, c};
    };

    test('shows the sign-in card with textContent and dialog attributes', () => {
        const {document, gate} = build();
        gate.show('signedOut');
        const overlay = document.body.children[0];
        expect(overlay.id).toBe('arc_gate');
        expect(overlay.attrs.role).toBe('dialog');
        expect(overlay.attrs['aria-modal']).toBe('true');
        const h2 = find(overlay, n => n.tagName === 'h2')[0];
        expect(h2.textContent).toBe('Sign in to use the editor');
        const links = find(overlay, n => n.tagName === 'a');
        expect(links.map(l => l.textContent)).toEqual(['Sign in', 'Create account']);
        expect(links[0].href).toContain('returnUrl=');
        expect(gate.mode()).toBe('signedOut');
    });

    test('expired link opens a new tab', () => {
        const {document, gate} = build();
        gate.show('expired');
        const a = find(document.body, n => n.tagName === 'a')[0];
        expect(a.target).toBe('_blank');
        expect(a.rel).toBe('noopener');
    });

    test('retry shows checking and refreshes', () => {
        const {document, gate, c} = build();
        gate.show('unreachable');
        find(document.body, n => n.tagName === 'button')[0].onclick();
        expect(gate.mode()).toBe('checking');
        expect(c.refresh).toHaveBeenCalled();
    });

    test('follows client status until released, then stays hidden', () => {
        const {document, gate, c} = build();
        const fire = status => {
            c.status = status;
            // onChange listeners are not exposed, so refresh through the stored callback
        };
        // use the real listener via a stub refresh that notifies
        const listeners = [];
        const client2 = {status: 'signedOut', onChange: cb => listeners.push(cb), refresh: jest.fn(), loginUrl: c.loginUrl, registerUrl: c.registerUrl, logoutUrl: c.logoutUrl};
        const g2 = createGate({document: fakeDocument(), t: createI18n('en'), client: client2, location});
        listeners[0]();
        expect(g2.mode()).toBe('signedOut');
        client2.status = 'unreachable';
        listeners[0]();
        expect(g2.mode()).toBe('unreachable');
        client2.status = 'signedIn';
        listeners[0]();
        expect(g2.mode()).toBe('loading');
        g2.release();
        expect(g2.isReleased()).toBe(true);
        expect(g2.mode()).toBeNull();
        client2.status = 'signedOut';
        listeners[0]();
        expect(g2.mode()).toBeNull();
        fire('signedIn');
        expect(gate.isReleased()).toBe(false);
        gate.hide();
        expect(document.body.children).toHaveLength(0);
    });

    test('viewDenied action calls onOpenMine, or releases without it', () => {
        const document = fakeDocument();
        const onOpenMine = jest.fn();
        const c = {status: 'signedIn', onChange: () => {}, refresh: jest.fn(), loginUrl: client.loginUrl, registerUrl: client.registerUrl, logoutUrl: client.logoutUrl};
        const gate = createGate({document, t: createI18n('en'), client: c, location, onOpenMine});
        gate.show('viewDenied');
        find(document.body, n => n.tagName === 'button')[0].onclick();
        expect(onOpenMine).toHaveBeenCalled();
        const d2 = fakeDocument();
        const g2 = createGate({document: d2, t: createI18n('en'), client: c, location});
        g2.show('viewDenied');
        find(d2.body, n => n.tagName === 'button')[0].onclick();
        expect(g2.isReleased()).toBe(true);
    });
});

test('a client change to signedIn does not replace viewDenied or forbidden with loading', () => {
    const listeners = [];
    const c2 = {status: 'signedIn', onChange: cb => listeners.push(cb), refresh: jest.fn(), loginUrl: client.loginUrl, registerUrl: client.registerUrl, logoutUrl: client.logoutUrl};
    const g = createGate({document: fakeDocument(), t: createI18n('en'), client: c2, location: {href: 'https://x.test/', origin: 'https://x.test', pathname: '/'}});
    g.show('viewDenied');
    listeners[0]();
    expect(g.mode()).toBe('viewDenied');
    g.show('forbidden');
    listeners[0]();
    expect(g.mode()).toBe('forbidden');
});
