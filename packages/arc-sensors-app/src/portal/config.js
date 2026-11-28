/*
 * Portal configuration. The portal base can be overridden only on a local host, so a link to the
 * hosted editor can never be pointed at a look-alike sign-in site.
 */
const DEFAULT_PORTAL_BASE = 'https://arrowcircuits.com';
const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

const resolvePortalBase = location => {
    try {
        if (!location || LOCAL_HOSTS.indexOf(location.hostname) === -1) return DEFAULT_PORTAL_BASE;
        const value = new URLSearchParams(String(location.search || '')).get('portal');
        if (!value) return DEFAULT_PORTAL_BASE;
        const url = new URL(value);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return DEFAULT_PORTAL_BASE;
        // origin only: no path, query or hash
        if ((url.pathname !== '/' && url.pathname !== '') || url.search || url.hash) return DEFAULT_PORTAL_BASE;
        return url.origin;
    } catch (e) {
        return DEFAULT_PORTAL_BASE;
    }
};

const editorUrl = location => location.origin + location.pathname;

module.exports = {DEFAULT_PORTAL_BASE, resolvePortalBase, editorUrl};
