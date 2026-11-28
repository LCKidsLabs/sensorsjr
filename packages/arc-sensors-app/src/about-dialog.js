/*
 * About dialog: plain DOM, no React. Opened from the menu bar's About button and the logo.
 */
require('./about-dialog.css');
const {sourceUrl, shortCommit, deployedDate, loadVersion} = require('./version');

const CREDIT = 'Built on the open-source Scratch editor by the Scratch Foundation (AGPL-3.0)';
const AGPL_URL = 'https://www.gnu.org/licenses/agpl-3.0.html';

let overlay = null;
let previousFocus = null;

const el = (tag, attrs, children) => {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(key => {
        if (key === 'text') node.textContent = attrs[key];
        else node.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(child => {
        node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
};

const link = (href, text) => el('a', {href, text, target: '_blank', rel: 'noopener'});

const close = () => {
    if (!overlay) return;
    document.removeEventListener('keydown', onKeyDown, true);
    overlay.remove();
    overlay = null;
    if (previousFocus && previousFocus.focus) previousFocus.focus();
};

function onKeyDown (event) {
    if (event.key === 'Escape') {
        event.stopPropagation();
        close();
    } else if (event.key === 'Tab' && overlay) {
        // focus trap-lite: keep Tab inside the dialog
        const focusable = Array.from(overlay.querySelectorAll('a[href], button'));
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }
}

const openAbout = () => {
    if (overlay) return;
    previousFocus = document.activeElement;

    const sourceLink = link(sourceUrl(null), 'Source code');
    const versionLine = el('p', {class: 'arc-about-version'});
    const closeButton = el('button', {type: 'button', class: 'arc-about-close', text: 'Close'});
    closeButton.addEventListener('click', close);

    const dialog = el(
        'div',
        {class: 'arc-about-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'arc-about-title'},
        [
            el('h2', {id: 'arc-about-title', text: 'About Arrow Sensors Junior'}),
            el('p', {text: CREDIT}),
            el('p', {}, [
                'Arrow Sensors Junior is free software under the GNU Affero General Public License v3.0. ',
                link('LICENSE', 'License text'),
                ' | ',
                link(AGPL_URL, 'About the AGPL')
            ]),
            el('p', {}, [sourceLink]),
            versionLine,
            closeButton
        ]
    );

    overlay = el('div', {class: 'arc-about-overlay'}, [dialog]);
    overlay.addEventListener('mousedown', event => {
        if (event.target === overlay) close();
    });
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKeyDown, true);
    closeButton.focus();

    loadVersion().then(info => {
        if (!overlay) return;
        sourceLink.setAttribute('href', sourceUrl(info));
        const commit = shortCommit(info);
        versionLine.textContent = commit ?
            `Version ${commit}, deployed ${deployedDate(info)}` :
            'Development build';
    });
};

module.exports = {CREDIT, openAbout, closeAbout: close};
