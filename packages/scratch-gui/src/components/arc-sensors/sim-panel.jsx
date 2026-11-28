import classNames from 'classnames';
import PropTypes from 'prop-types';
import React, {useCallback, useEffect, useState} from 'react';
import {defineMessages, useIntl} from 'react-intl';

import {ensureArcSensors} from '../../lib/arc-sensors/board-access.js';

import styles from './sim-panel.css';

const messages = defineMessages({
    title: {
        defaultMessage: 'Simulated board',
        description: 'Title of the panel that stands in for a real board',
        id: 'arcSensors.sim.title'
    },
    temperature: {
        defaultMessage: 'Temperature',
        description: 'Simulated board: temperature slider',
        id: 'arcSensors.sim.temperature'
    },
    humidity: {
        defaultMessage: 'Humidity',
        description: 'Simulated board: humidity slider',
        id: 'arcSensors.sim.humidity'
    },
    distance: {
        defaultMessage: 'Distance',
        description: 'Simulated board: distance sensor slider',
        id: 'arcSensors.sim.distance'
    },
    analog: {
        defaultMessage: 'Analog {pin}',
        description: 'Simulated board: analog pin slider; {pin} is like GP26',
        id: 'arcSensors.sim.analog'
    },
    switch: {
        defaultMessage: 'Switch {pin}',
        description: 'Simulated board: switch on a pin; {pin} is like GP14',
        id: 'arcSensors.sim.switch'
    },
    button: {
        defaultMessage: 'Button {pin}',
        description: 'Simulated board: press-and-hold button; {pin} is like GP15',
        id: 'arcSensors.sim.button'
    },
    led: {
        defaultMessage: 'Onboard LED',
        description: 'Simulated board: the LED on the board',
        id: 'arcSensors.sim.led'
    },
    outputs: {
        defaultMessage: 'Outputs',
        description: 'Simulated board: list of pins the project has switched on',
        id: 'arcSensors.sim.outputs'
    },
    on: {
        defaultMessage: 'on',
        description: 'Simulated board: a pin is on',
        id: 'arcSensors.sim.on'
    },
    off: {
        defaultMessage: 'off',
        description: 'Simulated board: a pin is off',
        id: 'arcSensors.sim.off'
    },
    collapse: {
        defaultMessage: 'Collapse',
        description: 'Simulated board: hide the controls',
        id: 'arcSensors.sim.collapse'
    },
    expand: {
        defaultMessage: 'Expand',
        description: 'Simulated board: show the controls',
        id: 'arcSensors.sim.expand'
    }
});

const ANALOG_PINS = [26, 27, 28];
const SWITCH_PINS = [14, 16];
const BUTTON_PIN = 15;

const pinLabel = pin => `GP${pin}`;

const ArcSimPanel = ({vm}) => {
    const intl = useIntl();
    const [board, setBoard] = useState(null);
    const [kind, setKind] = useState(null);
    const [simState, setSimState] = useState(null);
    const [collapsed, setCollapsed] = useState(false);

    useEffect(() => {
        let active = true;
        let current = null;
        const onState = next => {
            if (active) setKind(next.kind);
        };
        const onChange = next => {
            if (active) setSimState(next);
        };
        ensureArcSensors(vm)
            .then(found => {
                if (!active) return;
                current = found;
                setBoard(found);
                setKind(found.getState().kind);
                setSimState(found.sim.getState());
                found.on('state', onState);
                found.sim.on('change', onChange);
            })
            .catch(() => {});
        return () => {
            active = false;
            if (current) {
                current.off('state', onState);
                current.sim.off('change', onChange);
            }
        };
    }, [vm]);

    const set = useCallback(patch => {
        if (board) board.sim.set(patch);
    }, [board]);

    const toggleCollapsed = useCallback(() => setCollapsed(was => !was), []);

    const press = useCallback(() => set({buttonPressed: true}), [set]);
    const release = useCallback(() => set({buttonPressed: false}), [set]);
    const onButtonKeyDown = useCallback(event => {
        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            if (!event.repeat) press();
        }
    }, [press]);
    const onButtonKeyUp = useCallback(event => {
        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            release();
        }
    }, [release]);
    const onSwitchChange = useCallback(event => {
        const pin = Number(event.currentTarget.dataset.pin);
        set({switches: {[pin]: event.currentTarget.checked}});
    }, [set]);

    if (!board || kind !== 'sim' || !simState) return null;
    const slider = (key, label, min, max, unit, value, onChange) => (
        <label
            className={styles.row}
            key={key}
        >
            <span className={styles.rowLabel}>{label}</span>
            <input
                className={styles.slider}
                data-arc={`sim-${key}`}
                max={max}
                min={min}
                type="range"
                value={value}
                onChange={onChange}
            />
            <span className={styles.value}>{`${value} ${unit}`}</span>
        </label>
    );

    const outputs = simState.outputs || {};
    const outputPins = Object.keys(outputs)
        .map(Number)
        .sort((a, b) => a - b);

    return (
        <section
            aria-label={intl.formatMessage(messages.title)}
            className={styles.panel}
            data-arc="sim-panel"
        >
            <button
                aria-expanded={!collapsed}
                className={styles.header}
                data-arc="sim-toggle"
                title={intl.formatMessage(collapsed ? messages.expand : messages.collapse)}
                type="button"
                onClick={toggleCollapsed}
            >
                <span className={styles.title}>{intl.formatMessage(messages.title)}</span>
                <span
                    aria-hidden="true"
                    className={classNames(styles.chevron, {[styles.chevronCollapsed]: collapsed})}
                />
                <span className={styles.srOnly}>
                    {intl.formatMessage(collapsed ? messages.expand : messages.collapse)}
                </span>
            </button>
            {collapsed ? null : (
                <div className={styles.body}>
                    <div className={styles.column}>
                        {slider('temperature', intl.formatMessage(messages.temperature), -10, 50, '°C',
                            simState.temperatureC, e => set({temperatureC: Number(e.target.value)}))}
                        {slider('humidity', intl.formatMessage(messages.humidity), 0, 100, '%',
                            simState.humidity, e => set({humidity: Number(e.target.value)}))}
                        {slider('distance', intl.formatMessage(messages.distance), 2, 400, 'cm',
                            simState.distanceCm, e => set({distanceCm: Number(e.target.value)}))}
                        {ANALOG_PINS.map(pin => slider(
                            `analog-${pin}`,
                            intl.formatMessage(messages.analog, {pin: pinLabel(pin)}),
                            0, 100, '%',
                            simState.analog[pin],
                            e => set({analog: {[pin]: Number(e.target.value)}})
                        ))}
                    </div>
                    <div className={styles.column}>
                        <div className={styles.controls}>
                            {SWITCH_PINS.map(pin => (
                                <label
                                    className={styles.check}
                                    key={pin}
                                >
                                    <input
                                        checked={Boolean(simState.switches[pin])}
                                        data-arc={`sim-switch-${pin}`}
                                        data-pin={pin}
                                        type="checkbox"
                                        onChange={onSwitchChange}
                                    />
                                    <span>{intl.formatMessage(messages.switch, {pin: pinLabel(pin)})}</span>
                                </label>
                            ))}
                            <button
                                aria-pressed={Boolean(simState.buttonPressed)}
                                className={classNames(styles.button, {
                                    [styles.buttonPressed]: simState.buttonPressed
                                })}
                                data-arc={`sim-button-${BUTTON_PIN}`}
                                type="button"
                                onBlur={release}
                                onKeyDown={onButtonKeyDown}
                                onKeyUp={onButtonKeyUp}
                                onPointerDown={press}
                                onPointerLeave={release}
                                onPointerUp={release}
                            >
                                {intl.formatMessage(messages.button, {pin: pinLabel(BUTTON_PIN)})}
                            </button>
                        </div>
                        <div className={styles.led}>
                            <span
                                aria-hidden="true"
                                className={classNames(styles.ledLamp, {[styles.ledOn]: simState.led})}
                                data-arc="sim-led"
                                data-on={simState.led ? 'true' : 'false'}
                            />
                            <span>{intl.formatMessage(messages.led)}</span>
                            <span className={styles.srOnly}>
                                {intl.formatMessage(simState.led ? messages.on : messages.off)}
                            </span>
                        </div>
                        <div
                            className={styles.outputs}
                            data-arc="sim-outputs"
                        >
                            <span className={styles.outputsTitle}>{intl.formatMessage(messages.outputs)}</span>
                            <ul className={styles.outputList}>
                                {outputPins.map(pin => {
                                    const out = outputs[pin];
                                    const text = out.mode === 'pwm' ?
                                        `${out.value} %` :
                                        intl.formatMessage(out.value ? messages.on : messages.off);
                                    return (
                                        <li
                                            className={styles.output}
                                            data-arc={`sim-output-${pin}`}
                                            key={pin}
                                        >
                                            <span>{pinLabel(pin)}</span>
                                            <span>{text}</span>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};

ArcSimPanel.propTypes = {
    vm: PropTypes.shape({
        extensionManager: PropTypes.shape({
            isExtensionLoaded: PropTypes.func,
            loadExtensionURL: PropTypes.func
        }),
        runtime: PropTypes.shape({
            arcSensors: PropTypes.object
        })
    }).isRequired
};

export {
    messages,
    ArcSimPanel as default
};
