import React from 'react';
import {EventEmitter} from 'events';
import {act, fireEvent} from '@testing-library/react';

import {renderWithIntl} from '../../helpers/intl-helpers.jsx';
import ArcSimPanel from '../../../src/components/arc-sensors/sim-panel.jsx';

const initialSim = () => ({
    temperatureC: 22,
    humidity: 45,
    distanceCm: 50,
    analog: {26: 50, 27: 25, 28: 75},
    switches: {14: false, 16: false},
    buttonPressed: false,
    led: false,
    outputs: {}
});

const makeBoard = kind => {
    const board = new EventEmitter();
    const sim = new EventEmitter();
    sim.state = initialSim();
    sim.getState = () => sim.state;
    sim.set = jest.fn();
    board.sim = sim;
    board.getState = () => ({kind});
    return board;
};

const render = async kind => {
    const board = makeBoard(kind);
    const vm = {
        runtime: {arcSensors: board},
        extensionManager: {isExtensionLoaded: () => true, loadExtensionURL: jest.fn()}
    };
    const view = renderWithIntl(<ArcSimPanel vm={vm} />);
    await act(async () => {
        await Promise.resolve();
    });
    const q = hook => view.container.querySelector(`[data-arc="${hook}"]`);
    const change = patch => act(() => {
        board.sim.state = Object.assign({}, board.sim.state, patch);
        board.sim.emit('change', board.sim.state);
    });
    return {board, view, q, change};
};

describe('ArcSimPanel', () => {
    test('renders nothing unless the board is simulated', async () => {
        for (const kind of [null, 'serial']) {
            const {q, view} = await render(kind);
            expect(q('sim-panel')).toBeNull();
            view.unmount();
        }
    });

    test('shows the controls for the simulated board', async () => {
        const {q} = await render('sim');
        expect(q('sim-panel')).not.toBeNull();
        expect(q('sim-temperature').value).toBe('22');
        expect(q('sim-humidity').value).toBe('45');
        expect(q('sim-distance').value).toBe('50');
        expect(q('sim-analog-26').value).toBe('50');
        expect(q('sim-analog-27').value).toBe('25');
        expect(q('sim-analog-28').value).toBe('75');
        expect(q('sim-switch-14').checked).toBe(false);
        expect(q('sim-button-15')).not.toBeNull();
        expect(q('sim-led').getAttribute('data-on')).toBe('false');
        expect(q('sim-temperature').min).toBe('-10');
        expect(q('sim-temperature').max).toBe('50');
        expect(q('sim-distance').min).toBe('2');
        expect(q('sim-distance').max).toBe('400');
    });

    test('controls have accessible labels', async () => {
        const {view} = await render('sim');
        expect(view.getByLabelText(/Temperature/)).not.toBeNull();
        expect(view.getByLabelText(/Analog GP26/)).not.toBeNull();
        expect(view.getByLabelText(/Switch GP14/)).not.toBeNull();
    });

    test('sliders and switches call sim.set', async () => {
        const {board, q} = await render('sim');
        fireEvent.change(q('sim-temperature'), {target: {value: '30'}});
        expect(board.sim.set).toHaveBeenCalledWith({temperatureC: 30});
        fireEvent.change(q('sim-humidity'), {target: {value: '60'}});
        expect(board.sim.set).toHaveBeenCalledWith({humidity: 60});
        fireEvent.change(q('sim-distance'), {target: {value: '120'}});
        expect(board.sim.set).toHaveBeenCalledWith({distanceCm: 120});
        fireEvent.change(q('sim-analog-27'), {target: {value: '80'}});
        expect(board.sim.set).toHaveBeenCalledWith({analog: {27: 80}});
        fireEvent.click(q('sim-switch-16'));
        expect(board.sim.set).toHaveBeenCalledWith({switches: {16: true}});
    });

    test('the button is held down by pointer and by keys', async () => {
        const {board, q} = await render('sim');
        const button = q('sim-button-15');
        fireEvent.pointerDown(button);
        expect(board.sim.set).toHaveBeenLastCalledWith({buttonPressed: true});
        fireEvent.pointerUp(button);
        expect(board.sim.set).toHaveBeenLastCalledWith({buttonPressed: false});
        fireEvent.pointerDown(button);
        fireEvent.pointerLeave(button);
        expect(board.sim.set).toHaveBeenLastCalledWith({buttonPressed: false});
        fireEvent.keyDown(button, {key: ' '});
        expect(board.sim.set).toHaveBeenLastCalledWith({buttonPressed: true});
        fireEvent.keyUp(button, {key: ' '});
        expect(board.sim.set).toHaveBeenLastCalledWith({buttonPressed: false});
        fireEvent.keyDown(button, {key: 'Enter'});
        expect(board.sim.set).toHaveBeenLastCalledWith({buttonPressed: true});
    });

    test('the LED and outputs follow sim change events', async () => {
        const {q, change} = await render('sim');
        change({led: true, outputs: {16: {mode: 'pwm', value: 40}, 17: {mode: 'digital', value: 1}}});
        expect(q('sim-led').getAttribute('data-on')).toBe('true');
        expect(q('sim-output-16').textContent).toBe('GP1640 %');
        expect(q('sim-output-17').textContent).toBe('GP17on');
        change({led: false, outputs: {17: {mode: 'digital', value: 0}}});
        expect(q('sim-led').getAttribute('data-on')).toBe('false');
        expect(q('sim-output-16')).toBeNull();
        expect(q('sim-output-17').textContent).toBe('GP17off');
    });

    test('collapses and expands', async () => {
        const {q} = await render('sim');
        fireEvent.click(q('sim-toggle'));
        expect(q('sim-temperature')).toBeNull();
        expect(q('sim-panel')).not.toBeNull();
        fireEvent.click(q('sim-toggle'));
        expect(q('sim-temperature')).not.toBeNull();
    });

    test('appears when the board switches to simulated', async () => {
        const {board, q} = await render(null);
        expect(q('sim-panel')).toBeNull();
        board.getState = () => ({kind: 'sim'});
        act(() => board.emit('state', {kind: 'sim'}));
        expect(q('sim-panel')).not.toBeNull();
    });
});
