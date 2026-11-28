const {createPortalClient} = require('../src/portal/arc-portal');

const BASE = 'https://portal.test';
const GUID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

const reply = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('no body')) : Promise.resolve(body))
});

// routes: function (url, init) -> reply | Promise | throws
const makeClient = routes => {
    const calls = [];
    const fetch = (url, init) => {
        calls.push({url, init: init || {}});
        return Promise.resolve().then(() => routes(url, init || {}, calls));
    };
    return {client: createPortalClient({portalBase: BASE, fetch, now: () => 1}), calls};
};

const TOKEN = {headerName: 'X-CSRF', requestToken: 'tok1'};
const standard = (extra, state) => (url, init, calls) => {
    if (url === `${BASE}/api/portal/antiforgery`) {
        const n = calls.filter(c => c.url === url).length;
        return reply(200, {headerName: 'X-CSRF', requestToken: `tok${n}`});
    }
    if (url === `${BASE}/api/portal/me`) return reply(200, state || {authenticated: true, displayName: 'Ada', roles: ['Member']});
    return extra ? extra(url, init, calls) : reply(200, {});
};

describe('portal client: who-am-I', () => {
    test('signed in prefetches the antiforgery token', async () => {
        const {client, calls} = makeClient(standard());
        const seen = [];
        client.onChange(() => seen.push(client.status));
        await client.refresh();
        expect(client.status).toBe('signedIn');
        expect(client.user).toEqual({authenticated: true, displayName: 'Ada', roles: ['Member']});
        expect(seen).toEqual(['signedIn']);
        const me = calls[0];
        expect(me.url).toBe(`${BASE}/api/portal/me`);
        expect(me.init.credentials).toBe('include');
        expect(me.init.cache).toBe('no-store');
        await Promise.resolve();
        expect(calls.some(c => c.url.endsWith('/antiforgery'))).toBe(true);
    });

    test('signed out', async () => {
        const {client} = makeClient(standard(null, {authenticated: false}));
        await client.refresh();
        expect(client.status).toBe('signedOut');
        expect(client.user.roles).toEqual([]);
    });

    test('non-OK and network failure are unreachable and never reject', async () => {
        const bad = makeClient(() => reply(500, {}));
        await bad.client.refresh();
        expect(bad.client.status).toBe('unreachable');
        const down = makeClient(() => {
            throw new Error('offline');
        });
        await down.client.refresh();
        expect(down.client.status).toBe('unreachable');
    });
});

describe('portal client: antiforgery', () => {
    test('one in-flight request, then cached', async () => {
        const {client, calls} = makeClient(standard());
        await Promise.all([client.request('POST', '/api/portal/x', {}), client.request('POST', '/api/portal/y', {})]);
        await client.request('POST', '/api/portal/z', {});
        expect(calls.filter(c => c.url.endsWith('/antiforgery'))).toHaveLength(1);
    });

    test('non-GET carries the header, GET does not and needs no token', async () => {
        const {client, calls} = makeClient(standard());
        await client.request('GET', '/api/portal/x');
        expect(calls.some(c => c.url.endsWith('/antiforgery'))).toBe(false);
        await client.request('PUT', '/api/portal/x', {a: 1});
        const put = calls[calls.length - 1];
        expect(put.init.headers['X-CSRF']).toBe('tok1');
        expect(put.init.headers['Content-Type']).toBe('application/json');
        expect(put.init.headers.Accept).toBe('application/json');
        expect(put.init.body).toBe('{"a":1}');
        expect(put.init.credentials).toBe('include');
        expect(put.init.cache).toBe('no-store');
    });

    test('token resets when the sign-in state changes', async () => {
        let state = {authenticated: true, displayName: 'A', roles: []};
        const {client, calls} = makeClient((url, init, cs) => standard(null, state)(url, init, cs));
        await client.refresh();
        await client.request('POST', '/api/portal/x', {});
        const before = calls.filter(c => c.url.endsWith('/antiforgery')).length;
        state = {authenticated: false};
        await client.refresh();
        state = {authenticated: true, displayName: 'B', roles: []};
        await client.refresh();
        await client.request('POST', '/api/portal/x', {});
        expect(calls.filter(c => c.url.endsWith('/antiforgery')).length).toBeGreaterThan(before);
        const last = calls[calls.length - 1];
        expect(last.init.headers['X-CSRF']).not.toBe('tok1');
    });
});

describe('portal client: errors and retry', () => {
    test('400 without a known code resets the token and retries once', async () => {
        let puts = 0;
        const {client, calls} = makeClient(standard((url, init) => {
            if (init.method === 'PUT') {
                puts++;
                return puts === 1 ? reply(400, {}) : reply(200, {ok: 1});
            }
            return reply(200, {});
        }));
        await expect(client.request('PUT', '/api/portal/x', {})).resolves.toEqual({ok: 1});
        expect(puts).toBe(2);
        expect(calls.filter(c => c.url.endsWith('/antiforgery'))).toHaveLength(2);
    });

    test('a second 400 rejects; invalid and section-6 codes are not retried', async () => {
        let puts = 0;
        const {client} = makeClient(standard((url, init) => {
            if (init.method === 'PUT') puts++;
            return reply(400, {});
        }));
        await expect(client.request('PUT', '/api/portal/x', {})).rejects.toEqual({status: 400, code: null});
        expect(puts).toBe(2);

        puts = 0;
        const known = makeClient(standard((url, init) => {
            if (init.method === 'PUT') puts++;
            return reply(400, {code: 'invalidProjectJson'});
        }));
        await expect(known.client.request('PUT', '/api/portal/x', {})).rejects.toEqual({status: 400, code: 'invalidProjectJson'});
        expect(puts).toBe(1);

        puts = 0;
        const inv = makeClient(standard((url, init) => {
            if (init.method === 'PUT') puts++;
            return reply(400, {code: 'invalid'});
        }));
        await expect(inv.client.request('PUT', '/api/portal/x', {})).rejects.toMatchObject({code: 'invalid'});
        expect(puts).toBe(1);
    });

    test('normalizes status, code, savedUtc and detail; 204 is null', async () => {
        const {client} = makeClient(standard((url, init) => {
            if (url.endsWith('/stale')) return reply(409, {code: 'projectStale', savedUtc: '2026-01-01T00:00:00Z', detail: 'd'});
            if (url.endsWith('/gone')) return reply(404);
            if (url.endsWith('/empty')) return {ok: true, status: 204, json: () => Promise.reject(new Error('x'))};
            return reply(200, {});
        }));
        await expect(client.request('PUT', '/stale', {})).rejects.toEqual({
            status: 409, code: 'projectStale', savedUtc: '2026-01-01T00:00:00Z', detail: 'd'
        });
        await expect(client.request('GET', '/gone')).rejects.toEqual({status: 404, code: null});
        await expect(client.request('DELETE', '/empty')).resolves.toBeNull();
    });

    test('network failure rejects with status 0', async () => {
        const {client} = makeClient((url, init) => {
            if (url.endsWith('/antiforgery')) return reply(200, TOKEN);
            throw new Error('offline');
        });
        await expect(client.request('GET', '/api/portal/x')).rejects.toEqual({status: 0, code: null});
        await expect(client.request('POST', '/api/portal/x', {})).rejects.toEqual({status: 0, code: null});
    });
});

describe('portal client: keepalive and bytes', () => {
    test('keepalive only for small bodies', async () => {
        const {client, calls} = makeClient(standard());
        await client.request('PUT', '/api/portal/x', {a: 'small'}, {keepalive: true});
        expect(calls[calls.length - 1].init.keepalive).toBe(true);
        await client.request('PUT', '/api/portal/x', {a: 'x'.repeat(60000)}, {keepalive: true});
        expect(calls[calls.length - 1].init.keepalive).toBeUndefined();
        await client.request('PUT', '/api/portal/x', {a: 'small'});
        expect(calls[calls.length - 1].init.keepalive).toBeUndefined();
    });

    test('requestBytes sends the raw body with the token and content type', async () => {
        const {client, calls} = makeClient(standard());
        const bytes = new Uint8Array([1, 2, 3]);
        await client.requestBytes('PUT', '/api/portal/projects/assets/a.png', bytes, 'image/png');
        const c = calls[calls.length - 1];
        expect(c.init.body).toBe(bytes);
        expect(c.init.headers['Content-Type']).toBe('image/png');
        expect(c.init.headers['X-CSRF']).toBe('tok1');
    });
});

describe('portal client: URL helpers keep the hash', () => {
    const {client} = makeClient(standard());
    const href = 'https://sensorsjr.arrowcircuits.com/?a=1#AbCdEfGhIjKlMnOpQrStUv';

    test('login, register and logout', () => {
        expect(client.loginUrl(href)).toBe(`${BASE}/Portal/Account/Login?returnUrl=${encodeURIComponent(href)}`);
        expect(client.loginUrl(href)).toContain('%23AbCdEfGhIjKlMnOpQrStUv');
        expect(client.registerUrl(href)).toBe(`${BASE}/Portal/Account/Register?returnUrl=${encodeURIComponent(href)}`);
        expect(client.logoutUrl('https://x.test/')).toBe(`${BASE}/Portal/Account/Logout?returnUrl=${encodeURIComponent('https://x.test/')}`);
        expect(client.loginUrl()).toBe(`${BASE}/Portal/Account/Login`);
    });
});

describe('portal client: API wrappers', () => {
    const run = async (fn, reply2) => {
        const {client, calls} = makeClient(standard(() => reply2 || reply(200, {})));
        await fn(client);
        return calls[calls.length - 1];
    };

    test('projects', async () => {
        let c = await run(cl => cl.projects.list());
        expect(c.url).toBe(`${BASE}/api/portal/projects?editor=sensors&pageSize=0&sort=savedUtc&dir=desc`);
        expect(c.init.method).toBe('GET');
        c = await run(cl => cl.projects.current());
        expect(c.url).toBe(`${BASE}/api/portal/projects/current?editor=sensors`);
        c = await run(cl => cl.projects.get(GUID));
        expect(c.url).toBe(`${BASE}/api/portal/projects/${GUID}`);
        c = await run(cl => cl.projects.create({name: 'N', projectJson: '{}'}));
        expect(c.init.method).toBe('POST');
        expect(c.url).toBe(`${BASE}/api/portal/projects`);
        expect(JSON.parse(c.init.body)).toEqual({name: 'N', editor: 'sensors', projectJson: '{}'});
        c = await run(cl => cl.projects.save(GUID, {projectJson: '{}', savedUtc: 's', force: true}));
        expect(c.init.method).toBe('PUT');
        expect(JSON.parse(c.init.body)).toEqual({projectJson: '{}', savedUtc: 's', force: true});
        c = await run(cl => cl.projects.rename(GUID, 'x'));
        expect(c.url).toBe(`${BASE}/api/portal/projects/${GUID}/name`);
        expect(JSON.parse(c.init.body)).toEqual({name: 'x'});
        c = await run(cl => cl.projects.setCurrent(GUID));
        expect(c.url).toBe(`${BASE}/api/portal/projects/current/${GUID}`);
        expect(c.init.method).toBe('PUT');
        c = await run(cl => cl.projects.share(GUID));
        expect(c.url).toBe(`${BASE}/api/portal/projects/${GUID}/share`);
        expect(c.init.method).toBe('POST');
        c = await run(cl => cl.projects.unshare(GUID));
        expect(c.init.method).toBe('DELETE');
        c = await run(cl => cl.projects.copyShared('a/b'));
        expect(c.url).toBe(`${BASE}/api/portal/projects/shared/a%2Fb/copy`);
        expect(c.init.method).toBe('POST');
        c = await run(cl => cl.projects.putThumbnail(GUID, new Uint8Array(2)));
        expect(c.url).toBe(`${BASE}/api/portal/projects/${GUID}/thumbnail`);
        expect(c.init.headers['Content-Type']).toBe('image/png');
        expect(makeClient(standard()).client.projects.thumbnailUrl(GUID)).toBe(`${BASE}/api/portal/projects/${GUID}/thumbnail`);
    });

    test('assets', async () => {
        const {client} = makeClient(standard());
        expect(client.assets.url('abc', 'SVG')).toBe(`${BASE}/api/portal/projects/assets/abc.svg`);
        let c = await run(cl => cl.assets.put('abc', 'wav', new Uint8Array(1)));
        expect(c.url).toBe(`${BASE}/api/portal/projects/assets/abc.wav`);
        expect(c.init.method).toBe('PUT');
        c = await run(cl => cl.assets.usage());
        expect(c.url).toBe(`${BASE}/api/portal/projects/assets/usage`);
    });

    test('views', async () => {
        const {client} = makeClient(standard());
        let c = await run(cl => cl.views.get('teaching', GUID));
        expect(c.url).toBe(`${BASE}/api/portal/teaching/projects/${GUID}`);
        c = await run(cl => cl.views.get('family', GUID));
        expect(c.url).toBe(`${BASE}/api/portal/family/projects/${GUID}`);
        c = await run(cl => cl.views.get('handin', GUID));
        expect(c.url).toBe(`${BASE}/api/portal/handins/${GUID}/project`);
        expect(client.views.assetUrl('teaching', GUID, 'm', 'png')).toBe(`${BASE}/api/portal/teaching/projects/${GUID}/assets/m.png`);
        expect(client.views.assetUrl('family', GUID, 'm', 'png')).toBe(`${BASE}/api/portal/family/projects/${GUID}/assets/m.png`);
        expect(client.views.assetUrl('handin', GUID, 'm', 'wav')).toBe(`${BASE}/api/portal/handins/${GUID}/assets/m.wav`);
    });
});
