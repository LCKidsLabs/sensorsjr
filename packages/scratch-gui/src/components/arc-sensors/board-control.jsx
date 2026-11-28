import classNames from 'classnames';
import PropTypes from 'prop-types';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {defineMessages, useIntl} from 'react-intl';

import {ensureArcSensors, startFromUrl} from '../../lib/arc-sensors/board-access.js';

import styles from './board-control.css';

const messages = defineMessages({
    label: {
        defaultMessage: 'Board: {name}',
        description: 'Menu bar button showing which board the Sensors blocks use',
        id: 'arcSensors.board.label'
    },
    notConnected: {
        defaultMessage: 'not connected',
        description: 'Board name shown while no board is connected',
        id: 'arcSensors.board.notConnected'
    },
    connecting: {
        defaultMessage: 'connecting…',
        description: 'Board name shown while connecting',
        id: 'arcSensors.board.connecting'
    },
    simulated: {
        defaultMessage: 'simulated',
        description: 'Board name shown when the simulated board is in use',
        id: 'arcSensors.board.simulated'
    },
    genericName: {
        defaultMessage: 'MicroPython board',
        description: 'Name of a board that is not a Raspberry Pi Pico',
        id: 'arcSensors.board.genericName'
    },
    connect: {
        defaultMessage: 'Connect a board',
        description: 'Menu item: connect a real board over USB',
        id: 'arcSensors.board.connect'
    },
    disconnect: {
        defaultMessage: 'Disconnect',
        description: 'Menu item: disconnect the board',
        id: 'arcSensors.board.disconnect'
    },
    useSimulated: {
        defaultMessage: 'Use the simulated board',
        description: 'Menu item: use the board on screen instead of hardware',
        id: 'arcSensors.board.useSimulated'
    },
    setup: {
        defaultMessage: 'How to set up a board',
        description: 'Menu item: opens the page that explains how to install MicroPython on a board',
        id: 'arcSensors.board.setup'
    },
    noWebSerial: {
        defaultMessage: 'This browser can\'t talk to boards. Use Chrome or Edge on a computer, ' +
            'or use the simulated board.',
        description: 'Error: the browser has no Web Serial',
        id: 'arcSensors.error.noWebSerial'
    },
    portBusy: {
        defaultMessage: 'The board is busy: another page or tab (Arrow Sensors, for example) is using it. ' +
            'Only one page can use a board at a time. Close the board there, then try again.',
        description: 'Error: the serial port is open somewhere else',
        id: 'arcSensors.error.portBusy'
    },
    openFailed: {
        defaultMessage: 'The board could not be opened. Unplug it, plug it in again, then try again.',
        description: 'Error: opening the serial port failed',
        id: 'arcSensors.error.openFailed'
    },
    noMicroPython: {
        defaultMessage: 'The board didn\'t answer like MicroPython. Install MicroPython on it ' +
            '(see How to set up a board), then plug it in again.',
        description: 'Error: the device did not enter the MicroPython raw REPL',
        id: 'arcSensors.error.noMicroPython'
    },
    timeout: {
        defaultMessage: 'The board took too long to answer. Check the wiring, then try again.',
        description: 'Error: a command timed out',
        id: 'arcSensors.error.timeout'
    },
    disconnected: {
        defaultMessage: 'The board was unplugged. Plug it in again to carry on.',
        description: 'Error: the port was lost',
        id: 'arcSensors.error.disconnected'
    },
    pythonError: {
        defaultMessage: 'The board reported a problem: {detail}',
        description: 'Error: the board raised a Python error',
        id: 'arcSensors.error.pythonError'
    }
});

// Error codes that show a message; cancelled, interrupted and notConnected stay quiet.
const ERROR_MESSAGES = {
    noWebSerial: messages.noWebSerial,
    portBusy: messages.portBusy,
    openFailed: messages.openFailed,
    noMicroPython: messages.noMicroPython,
    timeout: messages.timeout,
    disconnected: messages.disconnected,
    pythonError: messages.pythonError
};

const SETUP_URL = 'micropython-setup.html';

const ArcBoardControl = ({vm}) => {
    const intl = useIntl();
    const [board, setBoard] = useState(null);
    const [state, setState] = useState(null);
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);

    useEffect(() => {
        let active = true;
        let current = null;
        const onState = next => {
            if (active) setState(next);
        };
        ensureArcSensors(vm)
            .then(found => {
                if (!active) return;
                current = found;
                setBoard(found);
                setState(found.getState());
                found.on('state', onState);
                startFromUrl(found);
            })
            .catch(() => {});
        return () => {
            active = false;
            if (current) current.off('state', onState);
        };
    }, [vm]);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = event => {
            if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
        };
        const onKeyDown = event => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open]);

    const toggle = useCallback(() => setOpen(wasOpen => !wasOpen), []);
    const close = useCallback(() => setOpen(false), []);
    const run = action => () => {
        setOpen(false);
        if (board) action(board);
    };

    const status = state ? state.status : 'disconnected';
    const kind = state ? state.kind : null;
    const connected = status === 'connected';

    let name;
    if (status === 'connecting') {
        name = intl.formatMessage(messages.connecting);
    } else if (!connected) {
        name = intl.formatMessage(messages.notConnected);
    } else if (kind === 'sim') {
        name = intl.formatMessage(messages.simulated);
    } else if (state.profileId === 'generic' || !state.boardName) {
        name = intl.formatMessage(messages.genericName);
    } else {
        name = state.boardName;
    }

    const error = state && state.error;
    const errorMessage = error && ERROR_MESSAGES[error.code] ?
        intl.formatMessage(ERROR_MESSAGES[error.code], {detail: error.detail || ''}) :
        null;

    return (
        <div
            className={styles.boardControl}
            data-arc="board-control"
            data-kind={kind || ''}
            data-status={status}
            ref={rootRef}
        >
            <button
                aria-expanded={open}
                aria-haspopup="menu"
                className={classNames(styles.button, {[styles.active]: open})}
                data-arc="board-button"
                type="button"
                onClick={toggle}
            >
                {intl.formatMessage(messages.label, {name})}
                {errorMessage ? (
                    <span
                        aria-hidden="true"
                        className={styles.warning}
                        data-arc="board-warning"
                    />
                ) : null}
                <span
                    aria-hidden="true"
                    className={styles.caret}
                />
            </button>
            {open ? (
                <div
                    className={styles.dropdown}
                    role="menu"
                >
                    {kind === 'serial' && connected ? null : (
                        <button
                            className={styles.item}
                            data-arc="board-connect"
                            role="menuitem"
                            type="button"
                            onClick={run(b => b.connectSerial({request: true}))}
                        >
                            {intl.formatMessage(messages.connect)}
                        </button>
                    )}
                    {kind === 'sim' ? null : (
                        <button
                            className={styles.item}
                            data-arc="board-simulate"
                            role="menuitem"
                            type="button"
                            onClick={run(b => b.useSimulated())}
                        >
                            {intl.formatMessage(messages.useSimulated)}
                        </button>
                    )}
                    {connected ? (
                        <button
                            className={styles.item}
                            data-arc="board-disconnect"
                            role="menuitem"
                            type="button"
                            onClick={run(b => b.disconnect())}
                        >
                            {intl.formatMessage(messages.disconnect)}
                        </button>
                    ) : null}
                    <a
                        className={styles.item}
                        data-arc="board-setup"
                        href={SETUP_URL}
                        rel="noopener noreferrer"
                        role="menuitem"
                        target="_blank"
                        onClick={close}
                    >
                        {intl.formatMessage(messages.setup)}
                    </a>
                    {errorMessage ? (
                        <p
                            className={styles.error}
                            data-arc="board-error"
                            role="alert"
                        >
                            {errorMessage}
                        </p>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
};

ArcBoardControl.propTypes = {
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
    ArcBoardControl as default
};
