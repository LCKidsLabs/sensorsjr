import {FormattedMessage} from 'react-intl';
import decks, {arcHiddenDecks} from '../../../src/lib/libraries/decks/index.jsx';
import {translateImage} from '../../../src/lib/libraries/decks/translate-image.js';
import {withArcMessages} from '../../../src/lib/arc-l10n';
import deckMessages from '../../../src/lib/arc-l10n/decks.json';

const LOCALES = ['en', 'es', 'fr', 'ru'];
const allDecks = Object.assign({}, decks, arcHiddenDecks);

const messageIds = deck => {
    const ids = [deck.name.props.id];
    deck.steps.forEach(step => ids.push(step.title.props.id));
    return ids;
};

describe('Arrow Sensors tutorial decks', () => {
    test('the default export is exactly getStarted', () => {
        expect(Object.keys(decks)).toEqual(['getStarted']);
        expect(decks.getStarted.urlId).toBe('getStarted');
        expect(decks.getStarted.category).toBe('gettingStarted');
    });

    test('hidden decks are named, have urlId equal to key, and are not in the default export', () => {
        expect(Object.keys(arcHiddenDecks).sort()).toEqual(['buttonGame', 'sensorsIntro']);
        Object.keys(arcHiddenDecks).forEach(key => {
            expect(arcHiddenDecks[key].urlId).toBe(key);
            expect(decks[key]).toBeUndefined();
        });
    });

    test('every deck has a thumbnail and image steps without video', () => {
        Object.keys(allDecks).forEach(key => {
            expect(allDecks[key].img).toBeTruthy();
            expect(allDecks[key].steps.length).toBeGreaterThan(0);
            allDecks[key].steps.forEach(step => {
                expect(step.video).toBeUndefined();
                expect(typeof step.image).toBe('string');
                expect(step.title.type).toBe(FormattedMessage);
            });
        });
    });

    test('every step image resolves for en, es, fr and ru', () => {
        Object.keys(allDecks).forEach(key => {
            allDecks[key].steps.forEach(step => {
                LOCALES.concat(['es-419', 'ja']).forEach(locale => {
                    expect(translateImage(step.image, locale)).toBeTruthy();
                });
            });
        });
    });

    test('an unknown image key resolves to nothing', () => {
        expect(translateImage('noSuchImage', 'fr')).toBeUndefined();
    });

    test('every message id exists in all four locales with matching id sets', () => {
        const expected = [];
        Object.keys(allDecks).forEach(key => expected.push(...messageIds(allDecks[key])));
        LOCALES.forEach(locale => {
            expect(Object.keys(deckMessages[locale]).sort()).toEqual(expected.slice().sort());
            expected.forEach(id => expect(deckMessages[locale][id]).toBeTruthy());
        });
    });

    test('English messages equal the defaultMessage', () => {
        Object.keys(allDecks).forEach(key => {
            const deck = allDecks[key];
            expect(deckMessages.en[deck.name.props.id]).toBe(deck.name.props.defaultMessage);
            deck.steps.forEach(step => {
                expect(deckMessages.en[step.title.props.id]).toBe(step.title.props.defaultMessage);
            });
        });
    });

    test('withArcMessages overlays per locale, maps es-419 to es and does not mutate its input', () => {
        const input = {'en': {a: 'A'}, 'es': {}, 'es-419': {}, 'fr': {}, 'ru': {}, 'de': {}};
        const out = withArcMessages(input);
        expect(input.en).toEqual({a: 'A'});
        expect(out.en.a).toBe('A');
        expect(out.en['arc.howtos.getStarted.name']).toBe('Getting Started');
        expect(out.es['arc.howtos.getStarted.name']).toBe(deckMessages.es['arc.howtos.getStarted.name']);
        expect(out['es-419']['arc.howtos.getStarted.name']).toBe(out.es['arc.howtos.getStarted.name']);
        expect(out.fr['arc.howtos.getStarted.name']).toBe(deckMessages.fr['arc.howtos.getStarted.name']);
        expect(out.ru['arc.howtos.buttonGame.name']).toBe(deckMessages.ru['arc.howtos.buttonGame.name']);
        expect(out.de).toEqual({});
    });
});
