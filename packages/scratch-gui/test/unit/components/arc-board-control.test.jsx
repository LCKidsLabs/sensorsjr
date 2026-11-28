import React from 'react';
import {EventEmitter} from 'events';
import {act, fireEvent} from '@testing-library/react';

import {renderWithIntl} from '../../helpers/intl-helpers.jsx';
import ArcBoardControl from '../../../src/components/arc-sensors/board-control.jsx';
import sensors from '../../../src/lib/arc-l10n/sensors.json';

const baseState = {
    status: 'disconnected',
    kind: null,
    profileId: null,
    boardName: null,
    machine: null,
    error: null,
    webSerial: true
};

const makeBoard = initial => {
    const board = new EventEmitter();
    let state = Object.assign({}, baseState, initial);
    board.getState = () => state;
    board.setState = patch => {
        state = Object.assign({}, state, patch);
        board.emit('state', state);
    };
    board.connectSerial = jest.fn(() => Promise.resolve(state));
    board.useSimulated = jest.fn(() => Promise.resolve(state));
    board.disconnect = jest.fn(() => Promise.resolve(state));
    return board;
};

const makeVm = board => ({
    runtime: {arcSensors: board},
    extensionManager: {
        isExtensionLoaded: () => true,
        loadExtensionURL: jest.fn(() => Promise.resolve())
    }
});

const messages = sensors.en;

const render = async initial => {
    const board = makeBoard(initial);
    const view = renderWithIntl(<ArcBoardControl vm={makeVm(board)} />);
    // let ensureArcSensors resolve
    await act(async () => {
        await Promise.resolve();
    });
    const q = hook => view.container.querySelector(`[data-arc="${hook}"]`);
    return {board, view, q};
};

describe('ArcBoardControl', () => {
    test('not connected: text, attributes and menu items', async () => {
        const {q} = await render();
        expect(q('board-control').getAttribute('data-status')).toBe('disconnected');
        expect(q('board-button').textContent).toBe('Board: not connected');
        fireEvent.click(q('board-button'));
        expect(q('board-connect')).not.toBeNull();
        expect(q('board-simulate')).not.toBeNull();
        expect(q('board-disconnect')).toBeNull();
        expect(q('board-setup').getAttribute('href')).toBe('micropython-setup.html');
        expect(q('board-setup').getAttribute('target')).toBe('_blank');
        expect(q('board-error')).toBeNull();
    });

    test('connecting', async () => {
        const {q} = await render({status: 'connecting'});
        expect(q('board-button').textContent).toBe('Board: connecting…');
        expect(q('board-control').getAttribute('data-status')).toBe('connecting');
    });

    test('connected serial board shows its name and hides Connect', async () => {
        const {q} = await render({
            status: 'connected', kind: 'serial', profileId: 'picow', boardName: 'Pico W'
        });
        expect(q('board-button').textContent).toBe('Board: Pico W');
        expect(q('board-control').getAttribute('data-kind')).toBe('serial');
        fireEvent.click(q('board-button'));
        expect(q('board-connect')).toBeNull();
        expect(q('board-simulate')).not.toBeNull();
        expect(q('board-disconnect')).not.toBeNull();
    });

    test('generic board is called MicroPython board', async () => {
        const {q} = await render({
            status: 'connected', kind: 'serial', profileId: 'generic', boardName: 'MicroPython board'
        });
        expect(q('board-button').textContent).toBe('Board: MicroPython board');
    });

    test('simulated board hides Use the simulated board', async () => {
        const {q} = await render({
            status: 'connected', kind: 'sim', profileId: 'sim', boardName: 'simulated'
        });
        expect(q('board-button').textContent).toBe('Board: simulated');
        fireEvent.click(q('board-button'));
        expect(q('board-simulate')).toBeNull();
        expect(q('board-connect')).not.toBeNull();
        expect(q('board-disconnect')).not.toBeNull();
    });

    test('menu items call the board and close the menu', async () => {
        const {board, q} = await render();
        fireEvent.click(q('board-button'));
        fireEvent.click(q('board-connect'));
        expect(board.connectSerial).toHaveBeenCalledWith({request: true});
        expect(q('board-connect')).toBeNull();
        fireEvent.click(q('board-button'));
        fireEvent.click(q('board-simulate'));
        expect(board.useSimulated).toHaveBeenCalled();
    });

    test('disconnect calls the board', async () => {
        const {board, q} = await render({status: 'connected', kind: 'sim', profileId: 'sim'});
        fireEvent.click(q('board-button'));
        fireEvent.click(q('board-disconnect'));
        expect(board.disconnect).toHaveBeenCalled();
    });

    test('closes on Escape and on an outside click', async () => {
        const {q} = await render();
        fireEvent.click(q('board-button'));
        expect(q('board-connect')).not.toBeNull();
        fireEvent.keyDown(document, {key: 'Escape'});
        expect(q('board-connect')).toBeNull();
        fireEvent.click(q('board-button'));
        fireEvent.mouseDown(document.body);
        expect(q('board-connect')).toBeNull();
    });

    test('follows the board state events', async () => {
        const {board, q} = await render();
        act(() => board.setState({status: 'connected', kind: 'sim', profileId: 'sim'}));
        expect(q('board-button').textContent).toBe('Board: simulated');
    });

    test('portBusy error says only one page can use the board at a time', async () => {
        const {q} = await render({error: {code: 'portBusy', detail: null}});
        expect(q('board-warning')).not.toBeNull();
        fireEvent.click(q('board-button'));
        const text = q('board-error').textContent;
        expect(text).toBe(messages['arcSensors.error.portBusy']);
        expect(text).toMatch(/Only one page can use a board at a time/);
        expect(text).toMatch(/Arrow Sensors/);
    });

    test('noWebSerial still shows Connect, with its message', async () => {
        const {q} = await render({webSerial: false, error: {code: 'noWebSerial', detail: null}});
        fireEvent.click(q('board-button'));
        expect(q('board-connect')).not.toBeNull();
        expect(q('board-error').textContent).toBe(messages['arcSensors.error.noWebSerial']);
    });

    test('every reported error code has a message; quiet codes show none', async () => {
        const codes = ['noWebSerial', 'portBusy', 'openFailed', 'noMicroPython', 'timeout', 'disconnected'];
        for (const code of codes) {
            const {q, view} = await render({error: {code, detail: null}});
            fireEvent.click(q('board-button'));
            expect(q('board-error').textContent).toBe(messages[`arcSensors.error.${code}`]);
            view.unmount();
        }
        const python = await render({error: {code: 'pythonError', detail: 'OSError: 5'}});
        fireEvent.click(python.q('board-button'));
        expect(python.q('board-error').textContent).toBe('The board reported a problem: OSError: 5');
        python.view.unmount();
        for (const code of ['cancelled', 'interrupted', 'notConnected']) {
            const {q, view} = await render({error: {code, detail: null}});
            expect(q('board-warning')).toBeNull();
            fireEvent.click(q('board-button'));
            expect(q('board-error')).toBeNull();
            view.unmount();
        }
    });

    test('unsubscribes from the board on unmount', async () => {
        const {board, view} = await render();
        expect(board.listenerCount('state')).toBe(1);
        view.unmount();
        expect(board.listenerCount('state')).toBe(0);
    });
});
