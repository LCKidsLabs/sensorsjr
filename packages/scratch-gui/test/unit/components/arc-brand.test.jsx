import React from 'react';
import {renderWithIntl} from '../../helpers/intl-helpers.jsx';
import {menuInitialState} from '../../../src/reducers/menus';
import {LoadingState} from '../../../src/reducers/project-state';
import {DEFAULT_MODE} from '../../../src/lib/settings/color-mode';
import {fireEvent} from '@testing-library/react';
import {PLATFORM} from '../../../src/lib/platform';
import MenuBar from '../../../src/components/menu-bar/menu-bar';
import configureStore from 'redux-mock-store';
import {Provider} from 'react-redux';
import VM from '@scratch/scratch-vm';
import {MenuRefProvider} from '../../../src/contexts/menu-ref-context.jsx';

describe('Brand lockup in the menu bar', () => {
    const store = configureStore()({
        locales: {isRtl: false, locale: 'en-US'},
        scratchGui: {
            menus: menuInitialState,
            projectState: {loadingState: LoadingState.NOT_LOADED},
            settings: {colorMode: DEFAULT_MODE},
            timeTravel: {year: 'NOW'},
            vm: new VM(),
            platform: {platform: PLATFORM.WEB}
        }
    });

    const render = (props = {}) => renderWithIntl(
        <Provider store={store}>
            <MenuRefProvider>
                <MenuBar {...props} />
            </MenuRefProvider>
        </Provider>
    );

    test('is one link to the editor home, named for the editor', () => {
        const {container} = render();
        const brand = container.querySelector('a#arc_brand.arc-brand');
        expect(brand).toBeTruthy();
        expect(brand.getAttribute('href')).toBe('/');
        expect(brand.getAttribute('aria-label')).toBe('Arrow Sensors Junior');
        expect(brand.getAttribute('title')).toBe('Arrow Sensors Junior home');
        expect(brand.querySelector('.arc-brand-text').textContent).toBe('Arrow Sensors Junior');
    });

    test('has a decorative 32 px icon', () => {
        const {container} = render();
        const icon = container.querySelector('#arc_brand img.arc-brand-icon');
        expect(icon.getAttribute('alt')).toBe('');
        expect(icon.getAttribute('width')).toBe('32');
        expect(icon.getAttribute('height')).toBe('32');
    });

    test('the old logo image is gone', () => {
        const {container} = render();
        expect(container.querySelector('#logo_img')).toBeNull();
    });

    test('a click is left to the browser: onClickLogo is not called and the link is not cancelled', () => {
        const onClickLogo = jest.fn();
        const {container} = render({onClickLogo});
        const proceeded = fireEvent.click(container.querySelector('#arc_brand'));
        expect(onClickLogo).not.toHaveBeenCalled();
        expect(proceeded).toBe(true);
    });
});
