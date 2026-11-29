/* Entry for tutorial.html: one tutorial deck outside the editor (no VM, no GUI). The URL (?deck=&step=&lang=) is the only input. */
import decks from '../../scratch-gui/src/lib/libraries/decks/index.jsx';
import {translateImage} from '../../scratch-gui/src/lib/libraries/decks/translate-image.js';
import deckMessages from '../../scratch-gui/src/lib/arc-l10n/decks.json';
import tutorialMessages from '../../scratch-gui/src/lib/arc-l10n/tutorial.json';
import brandIcon from '../../scratch-gui/src/components/menu-bar/arc-icon.svg';

const {LANGUAGES, LANGUAGE_NAMES, detectLanguage, parseParams, buildSearch, fill} = require('./tutorial-model');

const BRAND = 'Arrow Sensors Junior';

// Text of a <FormattedMessage> element in the deck list: our translation, else its English default.
const textOf = (element, lang) => {
    const table = deckMessages[lang] || deckMessages.en;
    return table[element.props.id] || deckMessages.en[element.props.id] || element.props.defaultMessage;
};

const ui = (key, lang, values) => {
    const table = tutorialMessages[lang] || tutorialMessages.en;
    return fill(table[key] || tutorialMessages.en[key], values || {});
};

const deckIds = Object.keys(decks);
// The deck list only holds image steps, but a step without an image is skipped rather than shown empty.
const stepsOf = id => decks[id].steps.filter(step => step.image);

const el = (tag, props, children) => {
    const node = document.createElement(tag);
    Object.keys(props || {}).forEach(key => {
        if (key === 'text') node.textContent = props[key];
        else node.setAttribute(key, props[key]);
    });
    (children || []).forEach(child => node.appendChild(child));
    return node;
};

const params = parseParams(window.location.search, deckIds, id => stepsOf(id).length, detectLanguage(window.navigator.language));
const {deck} = params;
let {step, lang} = params;

const root = document.getElementById('tut-root');
// The arrow-key handler of the deck on screen; null on the picker.
let stepBy = null;

const header = () => {
    const a = el('a', {
        id: 'arc_brand', 'class': 'arc-brand', 'href': '/', 'aria-label': BRAND, 'title': `${BRAND} home`
    }, [
        el('img', {'class': 'arc-brand-icon', 'src': brandIcon, 'alt': '', 'width': '32', 'height': '32'}),
        el('span', {'class': 'arc-brand-text', 'text': BRAND})
    ]);
    const label = ui('arc.tutorialPage.language', lang);
    const select = el('select', {id: 'tut-lang', 'aria-label': label, 'title': label},
        LANGUAGES.map(code => {
            const option = el('option', {value: code, text: LANGUAGE_NAMES[code]});
            if (code === lang) option.selected = true;
            return option;
        }));
    select.addEventListener('change', () => {
        lang = select.value;
        render();
        document.getElementById('tut-lang').focus();
    });
    return el('header', {}, [a, select]);
};

const renderPicker = () => {
    const title = ui('arc.tutorialPage.choose', lang);
    document.title = `${title} - ${BRAND}`;
    window.history.replaceState(null, '', `${window.location.pathname}?lang=${lang}`);
    const list = el('ul', {'class': 'picker'}, deckIds.map(id => el('li', {}, [
        el('a', {href: `?deck=${encodeURIComponent(id)}&lang=${lang}`, text: textOf(decks[id].name, lang)})
    ])));
    root.append(header(), el('div', {'class': 'page'}, [
        el('h1', {id: 'tut-title', text: title}),
        el('main', {}, [list])
    ]));
};

const renderDeck = () => {
    const steps = stepsOf(deck);
    const name = textOf(decks[deck].name, lang);
    document.title = `${name} - ${BRAND}`;

    const sections = steps.map((s, i) => {
        const text = textOf(s.title, lang);
        return el('section', {'class': 'tut-step'}, [
            el('h2', {text: ui('arc.tutorialPage.stepNumber', lang, {step: i + 1})}),
            el('img', {src: translateImage(s.image, lang), alt: ''}),
            el('p', {text})
        ]);
    });

    const prev = el('button', {type: 'button', id: 'tut-prev', text: ui('arc.tutorialPage.prev', lang)});
    const count = el('span', {id: 'tut-count', 'aria-live': 'polite'});
    const next = el('button', {type: 'button', id: 'tut-next', text: ui('arc.tutorialPage.next', lang)});
    const print = el('button', {type: 'button', id: 'tut-print', text: ui('arc.tutorialPage.print', lang)});
    const nav = el('nav', {id: 'tut-nav', 'aria-label': ui('arc.tutorialPage.steps', lang)}, [prev, count, next, print]);

    const show = () => {
        sections.forEach((section, i) => {
            section.hidden = i !== step - 1;
            const image = section.querySelector('img');
            const text = section.querySelector('p');
            [image, text].forEach(node => node.removeAttribute('id'));
            if (i === step - 1) {
                image.id = 'tut-image';
                text.id = 'tut-text';
                image.alt = text.textContent;
            }
        });
        count.textContent = ui('arc.tutorialPage.count', lang, {step, total: steps.length});
        prev.disabled = step <= 1;
        next.disabled = step >= steps.length;
        window.history.replaceState(null, '', window.location.pathname + buildSearch(deck, step, lang));
    };
    const go = delta => {
        const target = Math.min(Math.max(step + delta, 1), steps.length);
        if (target === step) return;
        step = target;
        show();
    };

    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    print.addEventListener('click', () => window.print());
    stepBy = go;

    root.append(header(), el('div', {'class': 'page'}, [
        el('h1', {id: 'tut-title', text: name}),
        el('main', {}, sections),
        nav
    ]));
    show();
};

// One keyboard handler for the life of the page; it follows whichever deck is on screen.
document.addEventListener('keydown', e => {
    if (!stepBy || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target && e.target.tagName === 'SELECT') return;
    if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
    } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
    }
});

const render = () => {
    document.documentElement.lang = lang;
    stepBy = null;
    root.textContent = '';
    if (deck) renderDeck();
    else renderPicker();
};

render();
