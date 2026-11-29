import React from 'react';
import {renderWithIntl} from '../../helpers/intl-helpers.jsx';
import '@testing-library/jest-dom';
import {PLATFORM} from '../../../src/lib/platform.js';

// Mock this utility because it uses dynamic imports that do not work with jest
jest.mock('../../../src/lib/libraries/decks/translate-image.js', () => { });

import Cards from '../../../src/components/cards/cards.jsx';
import {fireEvent} from '@testing-library/react';

describe('Cards component', () => {
    const defaultProps = () => ({
        activeDeckId: 'id1',
        content: {
            id1: {
                name: 'id1 - name',
                img: 'id1 - img',
                steps: [{video: 'videoUrl'}]
            }
        },
        dragging: false,
        expanded: true,
        isRtl: false,
        locale: 'en',
        onActivateDeckFactory: jest.fn(),
        onCloseCards: jest.fn(),
        onDrag: jest.fn(),
        onEndDrag: jest.fn(),
        onNextStep: jest.fn(),
        onPrevStep: jest.fn(),
        onShowAll: jest.fn(),
        onShrinkExpandCards: jest.fn(),
        onStartDrag: jest.fn(),
        showVideos: true,
        step: 0,
        x: 0,
        y: 0
    });

    // Arrow Sensors Junior: video steps render nothing (no Wistia player), so the upstream snapshot no longer applies.
    test.skip('showVideos=true shows the video step', () => {
        const {container} = renderWithIntl(<Cards
            {...defaultProps()}
            platform={PLATFORM.WEB}
            showVideos
        />);

        expect(container.firstChild).toMatchSnapshot();
    });

    test('showVideos=false shows the title image/name instead of video step', () => {
        const {container} = renderWithIntl(<Cards
            {...defaultProps()}
            showVideos={false}
        />);

        expect(container.firstChild).toMatchSnapshot();
    });

    describe('pop-out button', () => {
        afterEach(() => jest.restoreAllMocks());

        const render = props => renderWithIntl(<Cards
            {...defaultProps()}
            showVideos={false}
            content={{id1: {name: 'id1 - name', img: 'id1 - img', steps: [{video: 'a'}, {video: 'b'}, {video: 'c'}]}}}
            step={2}
            locale="es-419"
            {...props}
        />);

        test('is a real button named "Open in a new window" with an inline svg', () => {
            const {container, getByRole} = render();
            const button = getByRole('button', {name: 'Open in a new window'});
            expect(button.id).toBe('arc_tut_popout');
            expect(button.getAttribute('title')).toBe('Open in a new window');
            expect(button.querySelector('svg[viewBox="0 0 16 16"]')).toBeTruthy();
            expect(button.querySelectorAll('svg path[fill-rule="evenodd"]')).toHaveLength(2);
            expect(container.querySelector('img[src*="box-arrow"]')).toBeNull();
        });

        test('sits immediately left of the shrink button', () => {
            const {container} = render();
            const button = container.querySelector('#arc_tut_popout');
            expect(button.nextElementSibling.textContent).toMatch(/Shrink/);
        });

        test('opens the named popup on the deck, 1-based step and language, then closes the card', () => {
            const open = jest.spyOn(window, 'open').mockReturnValue({});
            const onCloseCards = jest.fn();
            const {container} = render({onCloseCards});
            fireEvent.click(container.querySelector('#arc_tut_popout'));
            expect(open).toHaveBeenCalledTimes(1);
            const [url, name, features] = open.mock.calls[0];
            expect(new URL(url).pathname).toMatch(/tutorial\.html$/);
            expect(new URL(url).search).toBe('?deck=id1&step=3&lang=es');
            expect(name).toBe('arc-tutorials');
            expect(features).toBe('popup,width=520,height=760');
            expect(onCloseCards).toHaveBeenCalledTimes(1);
        });

        test('closes the card only when a window came back', () => {
            jest.spyOn(window, 'open').mockReturnValue(null);
            jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
            const onCloseCards = jest.fn();
            const {container} = render({onCloseCards});
            fireEvent.click(container.querySelector('#arc_tut_popout'));
            expect(onCloseCards).not.toHaveBeenCalled();
        });
    });
});
