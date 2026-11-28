import {translateVideo} from '../../../src/lib/libraries/decks/translate-video.js';

// Arrow Sensors Junior: no hosted videos, so translateVideo passes ids through unchanged
// (the upstream per-locale Wistia id tests were removed).
describe('translateVideo', () => {
    test('returns the id unchanged', () => {
        expect(translateVideo('not-a-key', 'en')).toEqual('not-a-key');
        expect(translateVideo('intro-move-sayhello', 'ja')).toEqual('intro-move-sayhello');
    });
});
