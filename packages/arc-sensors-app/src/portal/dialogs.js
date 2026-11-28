/*
 * Portal dialogs: project picker, share dialog, stale bar, notice, read-only banner.
 * Plain DOM (textContent only), styled like about-dialog.
 */
try {
    // webpack bundles the stylesheet; under jest (node) it is not JavaScript, so the require is skipped.
    require('./dialogs.css');
} catch (e) {
    // no stylesheet in this environment
}

const getDoc = opts => (opts && opts.document) || document;

const el = (doc, tag, attrs, children) => {
    const node = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(key => {
        if (key === 'text') node.textContent = attrs[key];
        else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(child => node.appendChild(child));
    return node;
};

const button = (doc, text, onClick, cls) => {
    const node = el(doc, 'button', {type: 'button', class: cls || 'arc-portal-btn', text});
    node.addEventListener('click', onClick);
    return node;
};

/** Open a modal overlay around `dialog`; returns {close}. */
const openModal = (doc, dialog, onClose) => {
    const previousFocus = doc.activeElement;
    const overlay = el(doc, 'div', {class: 'arc-portal-overlay'}, [dialog]);
    let closed = false;
    const close = () => {
        if (closed) return;
        closed = true;
        doc.removeEventListener('keydown', onKeyDown, true);
        overlay.remove();
        if (previousFocus && previousFocus.focus) previousFocus.focus();
        if (onClose) onClose();
    };
    function onKeyDown (event) {
        if (event.key === 'Escape') {
            event.stopPropagation();
            close();
        } else if (event.key === 'Tab') {
            const focusable = Array.from(overlay.querySelectorAll('button, input, a[href]'));
            if (!focusable.length) return;
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (event.shiftKey && doc.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && doc.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }
    }
    overlay.addEventListener('mousedown', event => {
        if (event.target === overlay) close();
    });
    doc.body.appendChild(overlay);
    doc.addEventListener('keydown', onKeyDown, true);
    return {close, overlay};
};

const friendly = (opts, err, fallbackKey) => {
    if (opts.friendlyError) return opts.friendlyError(err, opts.t);
    return opts.t(fallbackKey);
};

/**
 * Project picker. `onPick(item)` is called with the chosen ProjectListItem; the dialog closes first.
 * opts: {client, t, onPick, friendlyError?, document?}
 */
const openProjectPicker = opts => {
    const {client, t, onPick} = opts;
    const doc = getDoc(opts);
    const status = el(doc, 'p', {class: 'arc-portal-status', role: 'status', text: ''});
    const list = el(doc, 'ul', {class: 'arc-portal-projects'});
    const cancel = button(doc, t('arcPortal.open.cancel'), () => modal.close());
    const dialog = el(doc, 'div', {
        class: 'arc-portal-dialog arc-portal-picker', role: 'dialog', 'aria-modal': 'true',
        'aria-labelledby': 'arc-portal-picker-title'
    }, [
        el(doc, 'h2', {id: 'arc-portal-picker-title', text: t('arcPortal.open.title')}),
        status,
        list,
        el(doc, 'div', {class: 'arc-portal-actions'}, [cancel])
    ]);
    const modal = openModal(doc, dialog);
    cancel.focus();

    client.projects.list().then(page => {
        const items = (page && page.items) || [];
        if (!items.length) {
            status.textContent = t('arcPortal.open.empty');
            return;
        }
        items.forEach(item => {
            const row = el(doc, 'button', {type: 'button', class: 'arc-portal-project'});
            if (item.hasThumbnail) {
                row.appendChild(el(doc, 'img', {
                    src: client.projects.thumbnailUrl(item.id), alt: '', width: '64', height: '48',
                    loading: 'lazy'
                }));
            } else {
                row.appendChild(el(doc, 'span', {class: 'arc-portal-thumb-empty'}));
            }
            const text = el(doc, 'span', {class: 'arc-portal-project-text'}, [
                el(doc, 'span', {class: 'arc-portal-project-name', text: item.name})
            ]);
            const when = item.savedUtc ? new Date(item.savedUtc) : null;
            if (when && !isNaN(when.getTime())) {
                text.appendChild(el(doc, 'span', {
                    class: 'arc-portal-project-date',
                    text: t('arcPortal.open.saved', {date: when.toLocaleString()})
                }));
            }
            if (item.isCurrent) {
                text.appendChild(el(doc, 'span', {class: 'arc-portal-current', text: t('arcPortal.open.current')}));
                row.setAttribute('aria-current', 'true');
            }
            row.appendChild(text);
            row.addEventListener('click', () => {
                modal.close();
                onPick(item);
            });
            list.appendChild(el(doc, 'li', {}, [row]));
        });
    }, err => {
        status.textContent = friendly(opts, err, 'arcPortal.open.failed');
    });
    return modal;
};

/**
 * Share dialog. opts: {client, t, project: {id, shareToken}, editorUrl, onChange(token|null), document?}
 */
const openShareDialog = opts => {
    const {client, t, project, editorUrl, onChange} = opts;
    const doc = getDoc(opts);
    const body = el(doc, 'div', {class: 'arc-portal-share-body'});
    const status = el(doc, 'p', {class: 'arc-portal-status', role: 'status', text: ''});
    const closeButton = button(doc, t('arcPortal.share.close'), () => modal.close());
    const dialog = el(doc, 'div', {
        class: 'arc-portal-dialog arc-portal-share', role: 'dialog', 'aria-modal': 'true',
        'aria-labelledby': 'arc-portal-share-title'
    }, [
        el(doc, 'h2', {id: 'arc-portal-share-title', text: t('arcPortal.share.title')}),
        body,
        status,
        el(doc, 'div', {class: 'arc-portal-actions'}, [closeButton])
    ]);
    const modal = openModal(doc, dialog);

    const change = async call => {
        status.textContent = '';
        try {
            await call();
        } catch (err) {
            status.textContent = friendly(opts, err, 'arcPortal.share.failed');
        }
        render();
    };

    function render () {
        while (body.firstChild) body.removeChild(body.firstChild);
        if (!project.shareToken) {
            body.appendChild(el(doc, 'p', {text: t('arcPortal.share.off')}));
            const turnOn = button(doc, t('arcPortal.share.turnOn'), () => change(async () => {
                const dto = await client.projects.share(project.id);
                project.shareToken = dto.shareToken;
                if (onChange) onChange(project.shareToken);
            }));
            body.appendChild(turnOn);
            turnOn.focus();
            return;
        }
        const input = el(doc, 'input', {
            type: 'text', readonly: 'readonly', class: 'arc-portal-share-url',
            value: `${editorUrl}#${project.shareToken}`, 'aria-label': t('arcPortal.share.on')
        });
        const copy = button(doc, t('arcPortal.share.copy'), () => {
            const done = () => {
                status.textContent = t('arcPortal.share.copied');
            };
            const nav = (opts.navigator || (typeof navigator === 'undefined' ? null : navigator));
            const fallback = () => {
                input.focus();
                input.select();
                try {
                    if (doc.execCommand('copy')) done();
                } catch (e) {
                    // the link stays selected for a manual copy
                }
            };
            if (nav && nav.clipboard && nav.clipboard.writeText) {
                nav.clipboard.writeText(input.value).then(done, fallback);
            } else {
                fallback();
            }
        });
        const turnOff = button(doc, t('arcPortal.share.turnOff'), () => change(async () => {
            await client.projects.unshare(project.id);
            project.shareToken = null;
            if (onChange) onChange(null);
        }), 'arc-portal-btn arc-portal-btn-quiet');
        body.appendChild(el(doc, 'p', {text: t('arcPortal.share.on')}));
        body.appendChild(input);
        body.appendChild(el(doc, 'div', {class: 'arc-portal-actions'}, [copy, turnOff]));
        copy.focus();
    }
    render();
    return modal;
};

let staleBar = null;
let notice = null;
let noticeTimer = null;
let banner = null;

const removeNode = node => {
    if (node && node.parentNode) node.parentNode.removeChild(node);
};

/** Stale bar. opts: {t, onReload, onKeepMine, document?} */
const showStaleBar = opts => {
    hideStaleBar();
    const doc = getDoc(opts);
    staleBar = el(doc, 'div', {class: 'arc-portal-bar arc-portal-stale', role: 'alert'}, [
        el(doc, 'span', {text: opts.t('arcPortal.save.stale')}),
        button(doc, opts.t('arcPortal.save.reload'), () => opts.onReload()),
        button(doc, opts.t('arcPortal.save.keepMine'), () => opts.onKeepMine())
    ]);
    doc.body.appendChild(staleBar);
    return staleBar;
};

const hideStaleBar = () => {
    removeNode(staleBar);
    staleBar = null;
};

/** A small notice that hides itself after 6 s. kind: 'info' | 'warn' | 'error'. opts: {document?, timers?} */
const showNotice = (text, kind, opts) => {
    const doc = getDoc(opts);
    const timers = (opts && opts.timers) || {setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: id => clearTimeout(id)};
    removeNode(notice);
    if (noticeTimer !== null) timers.clearTimeout(noticeTimer);
    notice = el(doc, 'div', {class: `arc-portal-notice arc-portal-notice-${kind || 'info'}`, role: 'status', text});
    doc.body.appendChild(notice);
    const mine = notice;
    noticeTimer = timers.setTimeout(() => {
        removeNode(mine);
        if (notice === mine) notice = null;
        noticeTimer = null;
    }, 6000);
    return notice;
};

const hideNotice = () => {
    removeNode(notice);
    notice = null;
};

/** "Read-only view: <name>. Changes are not saved." opts: {document?} */
const showReadOnlyBanner = (name, t, opts) => {
    const doc = getDoc(opts);
    removeNode(banner);
    banner = el(doc, 'div', {class: 'arc-portal-bar arc-portal-readonly', role: 'status', text: t('arcPortal.view.banner', {name})});
    doc.body.appendChild(banner);
    return banner;
};

const hideReadOnlyBanner = () => {
    removeNode(banner);
    banner = null;
};

module.exports = {
    openProjectPicker, openShareDialog, showStaleBar, hideStaleBar, showNotice, hideNotice,
    showReadOnlyBanner, hideReadOnlyBanner
};
