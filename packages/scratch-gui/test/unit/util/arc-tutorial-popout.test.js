import {openStandalone, standaloneLanguage, standaloneUrl} from '../../../src/lib/arc-tutorial-popout.js';

describe('standaloneLanguage', () => {
    test('keeps the four languages and maps regional codes', () => {
        expect(standaloneLanguage('en')).toBe('en');
        expect(standaloneLanguage('es-419')).toBe('es');
        expect(standaloneLanguage('fr')).toBe('fr');
        expect(standaloneLanguage('ru')).toBe('ru');
    });

    test('anything else is English', () => {
        expect(standaloneLanguage('de')).toBe('en');
        expect(standaloneLanguage()).toBe('en');
    });
});

describe('standaloneUrl', () => {
    test('has deck, 1-based step and language, next to the page', () => {
        expect(standaloneUrl('trafficLight', 3, 'fr', 'https://sensorsjr.arrowcircuits.com/index.html#abc'))
            .toBe('https://sensorsjr.arrowcircuits.com/tutorial.html?deck=trafficLight&step=3&lang=fr');
    });
});

describe('openStandalone', () => {
    let openSpy;
    let clickSpy;
    beforeEach(() => {
        openSpy = jest.spyOn(window, 'open');
        clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    });
    afterEach(() => jest.restoreAllMocks());

    test('a popup that opens is the only thing tried', () => {
        openSpy.mockReturnValue({});
        expect(openStandalone('u')).toBe(true);
        expect(openSpy).toHaveBeenCalledTimes(1);
        expect(openSpy).toHaveBeenCalledWith('u', 'arc-tutorials', 'popup,width=520,height=760');
        expect(clickSpy).not.toHaveBeenCalled();
    });

    test('a blocked popup falls back to a new tab', () => {
        openSpy.mockReturnValueOnce(null).mockReturnValueOnce({});
        expect(openStandalone('u')).toBe(true);
        expect(openSpy).toHaveBeenNthCalledWith(2, 'u', '_blank');
        expect(clickSpy).not.toHaveBeenCalled();
    });

    test('with nothing opened, a synthetic link is clicked and false comes back', () => {
        openSpy.mockReturnValue(null);
        expect(openStandalone('https://x.test/tutorial.html')).toBe(false);
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(document.querySelector('a[target="_blank"]')).toBeNull();
    });
});
