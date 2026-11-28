import React from 'react';
import {fireEvent} from '@testing-library/react';
import configureStore from 'redux-mock-store';
import {Provider} from 'react-redux';
import VM from '@scratch/scratch-vm';

import {renderWithIntl} from '../../helpers/intl-helpers.jsx';
import MenuBar from '../../../src/components/menu-bar/menu-bar';
import ArcAccountControl from '../../../src/components/arc-portal/account-control.jsx';
import {menuInitialState} from '../../../src/reducers/menus';
import {LoadingState} from '../../../src/reducers/project-state';
import {DEFAULT_MODE} from '../../../src/lib/settings/color-mode';
import {PLATFORM} from '../../../src/lib/platform';
import {MenuRefProvider} from '../../../src/contexts/menu-ref-context.jsx';
import portal from '../../../src/lib/arc-l10n/portal.json';

describe('Arrow Sensors Junior portal menu', () => {
    const store = configureStore()({
        locales: {
            isRtl: false,
            locale: 'en-US'
        },
        scratchGui: {
            menus: menuInitialState,
            projectState: {
                loadingState: LoadingState.NOT_LOADED
            },
            settings: {
                colorMode: DEFAULT_MODE
            },
            timeTravel: {
                year: 'NOW'
            },
            vm: new VM(),
            platform: {
                platform: PLATFORM.WEB
            }
        }
    });

    const render = (props = {}) => renderWithIntl(
        <Provider store={store}>
            <MenuRefProvider>
                <MenuBar
                    canManageFiles
                    {...props}
                />
            </MenuRefProvider>
        </Provider>
    );

    const openFileMenu = container => {
        fireEvent.click(container.querySelector('button[aria-label="File menu"]'));
        return container;
    };

    const itemTexts = container =>
        Array.from(container.querySelectorAll('li')).map(li => li.textContent);

    test('Open… appears only with arcOnOpen, and calls it', () => {
        const without = openFileMenu(render().container);
        expect(itemTexts(without)).toContain('New');
        expect(itemTexts(without)).not.toContain(portal.en['arcPortal.menu.open']);

        const arcOnOpen = jest.fn();
        const {container} = render({arcOnOpen});
        openFileMenu(container);
        const items = Array.from(container.querySelectorAll('li'));
        const texts = items.map(li => li.textContent);
        expect(texts).toContain('Open…');
        // right after New
        expect(texts.indexOf('Open…')).toBe(texts.indexOf('New') + 1);
        fireEvent.click(items[texts.indexOf('Open…')]);
        expect(arcOnOpen).toHaveBeenCalledTimes(1);
    });

    test('New calls arcOnNew when set, without confirming', () => {
        const arcOnNew = jest.fn();
        const confirmReadyToReplaceProject = jest.fn(() => true);
        const onClickNew = jest.fn();
        const {container} = render({arcOnNew, confirmReadyToReplaceProject, onClickNew});
        openFileMenu(container);
        const items = Array.from(container.querySelectorAll('li'));
        fireEvent.click(items.find(li => li.textContent === 'New'));
        expect(arcOnNew).toHaveBeenCalledTimes(1);
        expect(confirmReadyToReplaceProject).not.toHaveBeenCalled();
    });

    test('account control: only with arcAccount', () => {
        expect(render().container.querySelector('[data-arc="account-control"]')).toBeNull();
        const account = {displayName: 'Ada', signOutHref: 'https://example.test/out?returnUrl=x'};
        const {container} = render({arcAccount: account});
        expect(container.querySelector('[data-arc="account-control"]')).not.toBeNull();
    });

    test('account control renders the name and the sign-out link', () => {
        const account = {displayName: 'Ada', signOutHref: 'https://example.test/out?returnUrl=x'};
        const {container} = renderWithIntl(<ArcAccountControl account={account} />);
        const button = container.querySelector('[data-arc="account-button"]');
        expect(button.textContent).toBe('Signed in as Ada');
        expect(container.querySelector('[data-arc="account-sign-out"]')).toBeNull();
        fireEvent.click(button);
        const link = container.querySelector('[data-arc="account-sign-out"]');
        expect(link.tagName).toBe('A');
        expect(link.getAttribute('href')).toBe(account.signOutHref);
        expect(link.textContent).toBe('Sign out');
    });
});
