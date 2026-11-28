/*
 * Hash routes: #<22-char share token> and #view/<kind>/<guid>. Anything else is ignored.
 */
const SHARE = /^[A-Za-z0-9_-]{22}$/;
const VIEW = /^view\/(teaching|family|handin)\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/;

const parseHash = hash => {
    const raw = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
    if (SHARE.test(raw)) return {type: 'share', token: raw};
    const view = VIEW.exec(raw);
    if (view) return {type: 'view', kind: view[1], id: view[2]};
    return {type: 'none'};
};

const dropHash = (history, location) => {
    history.replaceState(null, '', location.pathname + location.search);
};

module.exports = {parseHash, dropHash};
