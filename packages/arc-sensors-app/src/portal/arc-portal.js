/*
 * Arrow Circuits portal client: who-am-I, antiforgery token, JSON and raw calls, URL helpers and
 * the projects / assets / views API wrappers. All dependencies (fetch, now) are injected.
 */
const {CODES} = require('./errors');

const KEEPALIVE_LIMIT = 60000;
const PROJECTS = '/api/portal/projects';

const byteLength = s => {
    try {
        return new TextEncoder().encode(s).length;
    } catch (e) {
        return s.length * 3;
    }
};

const createPortalClient = ({portalBase, fetch, now}) => {
    const clock = now || Date.now;
    const listeners = [];
    let csrf = null;
    let csrfPromise = null;
    let prevAuthenticated = null;

    const client = {
        portalBase,
        status: 'checking',
        user: {authenticated: false, displayName: null, roles: []},
        lastRefreshAt: 0
    };

    const resetToken = () => {
        csrf = null;
        csrfPromise = null;
    };

    const networkError = () => ({status: 0, code: null});

    const errorOf = r => r.json().then(j => j || {}, () => ({})).then(j => {
        const e = {status: r.status, code: (j && typeof j.code === 'string') ? j.code : null};
        if (j && j.savedUtc) e.savedUtc = j.savedUtc;
        if (j && typeof j.detail === 'string') e.detail = j.detail;
        return e;
    });

    const ensureToken = () => {
        if (csrf) return Promise.resolve(csrf);
        if (!csrfPromise) {
            let p;
            try {
                p = fetch(`${portalBase}/api/portal/antiforgery`, {credentials: 'include', cache: 'no-store'});
            } catch (e) {
                p = Promise.reject(e);
            }
            const promise = p.then(r => {
                if (!r.ok) return errorOf(r).then(e => {
                    throw e;
                });
                return r.json();
            }, () => {
                throw networkError();
            }).then(j => {
                if (csrfPromise !== promise) return ensureToken(); // a reset happened meanwhile: this reply is stale
                csrf = {headerName: j.headerName, requestToken: j.requestToken};
                csrfPromise = null;
                return csrf;
            }, e => {
                if (csrfPromise === promise) csrfPromise = null;
                throw e;
            });
            csrfPromise = promise;
        }
        return csrfPromise;
    };

    /**
     * Shared sender. `build(token)` returns {headers, body, keepalive}. A 400 on a non-GET whose
     * code is not 'invalid' (or a known code) refetches the token and retries once.
     */
    const send = (method, url, build, retried) => {
        const nonGet = method !== 'GET';
        const go = token => {
            const parts = build(token);
            const init = {method, headers: parts.headers, credentials: 'include', cache: 'no-store'};
            if (parts.body !== undefined) init.body = parts.body;
            if (parts.keepalive) init.keepalive = true;
            let p;
            try {
                p = fetch(`${portalBase}${url}`, init);
            } catch (e) {
                return Promise.reject(networkError());
            }
            return p.then(r => {
                if (r.ok) return r.status === 204 ? null : r.json().catch(() => null);
                return errorOf(r).then(e => {
                    if (nonGet && r.status === 400 && e.code !== 'invalid' && CODES.indexOf(e.code) === -1 && !retried) {
                        resetToken();
                        return send(method, url, build, true);
                    }
                    throw e;
                });
            }, () => {
                throw networkError();
            });
        };
        if (!nonGet) return go(null);
        if (csrf) return go(csrf);
        return ensureToken().then(go);
    };

    const withToken = (headers, token) => {
        if (token) headers[token.headerName] = token.requestToken;
        return headers;
    };

    const request = (method, path, body, opts) => {
        const o = opts || {};
        const nonGet = method !== 'GET';
        const json = body === undefined ? undefined : JSON.stringify(body);
        return send(method, path, token => {
            const headers = {Accept: 'application/json'};
            if (json !== undefined) headers['Content-Type'] = 'application/json';
            return {
                headers: nonGet ? withToken(headers, token) : headers,
                body: json,
                keepalive: !!(o.keepalive && json !== undefined && byteLength(json) < KEEPALIVE_LIMIT)
            };
        });
    };

    const requestBytes = (method, path, bytes, contentType) => send(method, path, token => {
        const headers = {Accept: 'application/json'};
        if (contentType) headers['Content-Type'] = contentType;
        return {headers: withToken(headers, token), body: bytes, keepalive: false};
    });

    const notify = () => {
        listeners.forEach(cb => {
            try {
                cb(client.user);
            } catch (e) {
                console.warn('arcPortal: listener failed', e);
            }
        });
    };

    client.refresh = () => {
        let p;
        try {
            p = fetch(`${portalBase}/api/portal/me`, {credentials: 'include', cache: 'no-store'})
                .then(r => {
                    if (!r.ok) throw new Error(`HTTP ${r.status}`);
                    return r.json();
                })
                .then(data => {
                    client.user = {
                        authenticated: !!(data && data.authenticated),
                        displayName: (data && data.displayName) || null,
                        roles: (data && Array.isArray(data.roles)) ? data.roles : []
                    };
                    client.status = client.user.authenticated ? 'signedIn' : 'signedOut';
                });
        } catch (e) {
            p = Promise.reject(e);
        }
        return p.catch(() => {
            client.user = {authenticated: false, displayName: null, roles: []};
            client.status = 'unreachable';
        }).then(() => {
            client.lastRefreshAt = clock();
            if (client.status !== 'unreachable') {
                const signedIn = client.status === 'signedIn';
                if (prevAuthenticated !== null && prevAuthenticated !== signedIn) resetToken();
                prevAuthenticated = signedIn;
                if (signedIn) ensureToken().catch(() => {});
            }
            notify();
        });
    };

    client.onChange = cb => {
        if (typeof cb === 'function') listeners.push(cb);
    };

    // URL helpers
    const accountUrl = (page, returnUrl) => {
        let url = `${portalBase}/Portal/Account/${page}`;
        if (returnUrl) url += `?returnUrl=${encodeURIComponent(returnUrl)}`;
        return url;
    };
    client.loginUrl = returnUrl => accountUrl('Login', returnUrl);
    client.registerUrl = returnUrl => accountUrl('Register', returnUrl);
    client.logoutUrl = returnUrl => accountUrl('Logout', returnUrl);

    client.request = request;
    client.requestBytes = requestBytes;
    client.ensureToken = ensureToken;

    const e = encodeURIComponent;
    const asset = (md5, ext) => `${e(md5)}.${e(String(ext).toLowerCase())}`;

    client.projects = {
        list: () => request('GET', `${PROJECTS}?editor=sensors&pageSize=0&sort=savedUtc&dir=desc`),
        current: () => request('GET', `${PROJECTS}/current?editor=sensors`),
        get: id => request('GET', `${PROJECTS}/${e(id)}`),
        create: ({name, projectJson}) => request('POST', PROJECTS, {name, editor: 'sensors', projectJson}),
        save: (id, {projectJson, savedUtc, force}, opts) =>
            request('PUT', `${PROJECTS}/${e(id)}`, {projectJson, savedUtc, force}, opts),
        rename: (id, name) => request('PUT', `${PROJECTS}/${e(id)}/name`, {name}),
        setCurrent: id => request('PUT', `${PROJECTS}/current/${e(id)}`),
        share: id => request('POST', `${PROJECTS}/${e(id)}/share`),
        unshare: id => request('DELETE', `${PROJECTS}/${e(id)}/share`),
        copyShared: token => request('POST', `${PROJECTS}/shared/${e(token)}/copy`),
        putThumbnail: (id, pngBytes) => requestBytes('PUT', `${PROJECTS}/${e(id)}/thumbnail`, pngBytes, 'image/png'),
        thumbnailUrl: id => `${portalBase}${PROJECTS}/${e(id)}/thumbnail`
    };

    const mimeOf = ext => ({
        svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', gif: 'image/gif',
        bmp: 'image/bmp', wav: 'audio/wav', mp3: 'audio/mpeg'
    }[String(ext).toLowerCase()] || 'application/octet-stream');

    client.assets = {
        put: (md5, ext, bytes) => requestBytes('PUT', `${PROJECTS}/assets/${asset(md5, ext)}`, bytes, mimeOf(ext)),
        url: (md5, ext) => `${portalBase}${PROJECTS}/assets/${asset(md5, ext)}`,
        usage: () => request('GET', `${PROJECTS}/assets/usage`)
    };

    const viewPath = (kind, id) => {
        if (kind === 'teaching') return `/api/portal/teaching/projects/${e(id)}`;
        if (kind === 'family') return `/api/portal/family/projects/${e(id)}`;
        if (kind === 'handin') return `/api/portal/handins/${e(id)}`;
        throw new Error(`Unknown view kind: ${kind}`);
    };

    client.views = {
        get: (kind, id) => request('GET', kind === 'handin' ? `${viewPath(kind, id)}/project` : viewPath(kind, id)),
        assetUrl: (kind, id, md5, ext) => `${portalBase}${viewPath(kind, id)}/assets/${asset(md5, ext)}`
    };

    return client;
};

module.exports = {createPortalClient};
