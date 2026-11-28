/*
 * Sign-in gate: a full-page overlay shown until a project can be opened. Plain DOM, textContent only.
 * The CSS is required only in a browser bundle so jest (node) can load this module.
 */
if (typeof window !== 'undefined') require('./gate.css');

const gateModel = (mode, ctx) => {
    const c = ctx || {};
    const fn = f => (typeof f === 'function' ? f : () => '');
    const loginUrl = fn(c.loginUrl);
    const registerUrl = fn(c.registerUrl);
    const logoutUrl = fn(c.logoutUrl);
    const here = c.href || '';
    const editor = c.editorUrl || '';
    switch (mode) {
    case 'signedOut':
        return {
            titleKey: 'arcPortal.gate.signedOut.title',
            textKey: 'arcPortal.gate.signedOut.text',
            actions: [
                {labelKey: 'arcPortal.gate.signIn', href: loginUrl(here), newTab: false},
                {labelKey: 'arcPortal.gate.createAccount', href: registerUrl(here), newTab: false}
            ]
        };
    case 'unreachable':
        return {
            titleKey: 'arcPortal.gate.unreachable.title',
            textKey: 'arcPortal.gate.unreachable.text',
            actions: [{labelKey: 'arcPortal.gate.retry', action: 'retry'}]
        };
    case 'expired':
        return {
            titleKey: 'arcPortal.gate.expired.title',
            textKey: 'arcPortal.gate.expired.text',
            actions: [
                {labelKey: 'arcPortal.gate.signInNewTab', href: loginUrl(), newTab: true},
                {labelKey: 'arcPortal.gate.retry', action: 'retry'}
            ]
        };
    case 'forbidden':
        return {
            titleKey: 'arcPortal.gate.forbidden.title',
            textKey: null,
            actions: [{labelKey: 'arcPortal.gate.signOut', href: logoutUrl(editor), newTab: false}]
        };
    case 'loading':
        return {titleKey: 'arcPortal.gate.loading.title', textKey: null, actions: []};
    case 'viewDenied':
        return {
            titleKey: 'arcPortal.gate.viewDenied.title',
            textKey: 'arcPortal.gate.viewDenied.text',
            actions: [{labelKey: 'arcPortal.gate.openMine', action: 'openMine'}]
        };
    default:
        return {titleKey: 'arcPortal.gate.checking.title', textKey: null, actions: []};
    }
};

/**
 * @param {object} options {document, t, client, location, onOpenMine}. `t` may be replaced later
 *   by passing a getter function via `getT`; `onOpenMine` runs for the viewDenied action (the
 *   session drops the hash and resumes); without it the gate is just released.
 * @returns {{show, hide, release, mode, isReleased}} gate controller
 */
const createGate = ({document, t, getT, client, location, onOpenMine}) => {
    let overlay = null;
    let current = null;
    let released = false;
    const tr = (...args) => (getT ? getT() : t)(...args);

    const el = (tag, cls, text) => {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text) node.textContent = text;
        return node;
    };

    const hide = () => {
        current = null;
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    };

    const release = () => {
        released = true;
        hide();
    };

    const show = mode => {
        if (!document.body) return;
        if (!overlay) {
            overlay = el('div', '');
            overlay.id = 'arc_gate';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
        }
        if (!overlay.parentNode) document.body.appendChild(overlay);
        current = mode;
        while (overlay.firstChild) overlay.removeChild(overlay.firstChild);

        const model = gateModel(mode, {
            href: location.href,
            editorUrl: location.origin + location.pathname,
            loginUrl: client.loginUrl,
            registerUrl: client.registerUrl,
            logoutUrl: client.logoutUrl
        });
        const card = el('div', 'arc-gate-card');
        card.appendChild(el('h2', '', tr(model.titleKey)));
        if (model.textKey) card.appendChild(el('p', '', tr(model.textKey)));
        if (model.actions.length) {
            const actions = el('div', 'arc-gate-actions');
            model.actions.forEach(a => {
                let node;
                if (a.href) {
                    node = el('a', 'arc-gate-button', tr(a.labelKey));
                    node.href = a.href;
                    if (a.newTab) {
                        node.target = '_blank';
                        node.rel = 'noopener';
                    }
                } else {
                    node = el('button', 'arc-gate-button', tr(a.labelKey));
                    node.type = 'button';
                    node.onclick = () => {
                        if (a.action === 'retry') {
                            show('checking');
                            client.refresh();
                        } else if (a.action === 'openMine') {
                            if (onOpenMine) onOpenMine();
                            else release();
                        }
                    };
                }
                actions.appendChild(node);
            });
            card.appendChild(actions);
        }
        overlay.appendChild(card);
    };

    // Before release the gate follows who-am-I; afterwards the session drives it.
    client.onChange(() => {
        if (released) return;
        if (client.status === 'signedIn') {
            if (current !== 'forbidden' && current !== 'viewDenied') show('loading');
        } else if (client.status === 'unreachable') {
            show('unreachable');
        } else if (client.status === 'signedOut') {
            show('signedOut');
        }
    });

    return {show, hide, release, mode: () => current, isReleased: () => released};
};

module.exports = {gateModel, createGate};
