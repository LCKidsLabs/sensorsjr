import {rebrandMessages} from '../../../src/lib/arc-rebrand';

describe('rebrandMessages', () => {
    test('replaces the product name but keeps Scratch Foundation', () => {
        const out = rebrandMessages({en: {a: 'Welcome to Scratch', b: 'Scratch Foundation', c: 'Hi, Scratch!'}});
        expect(out.en.a).toBe('Welcome to Arrow Sensors Junior');
        expect(out.en.b).toBe('Scratch Foundation');
        expect(out.en.c).toBe('Hi, Arrow Sensors Junior!');
    });

    test('turns "Scratch 3.0" into just the product name', () => {
        const out = rebrandMessages({en: {a: 'Scratch 3.0 telemetry'}});
        expect(out.en.a).toBe('Arrow Sensors Junior telemetry');
    });

    test('replaces links to remote hosts', () => {
        const out = rebrandMessages({en: {a: 'See https://scratch.mit.edu/faq for more'}});
        expect(out.en.a).toBe('See https://arrowcircuits.com/ for more');
    });
});
