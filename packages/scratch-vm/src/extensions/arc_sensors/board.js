const EventEmitter = require('events');
const {PROFILES, detectProfile, getProfile} = require('./profiles');
const SimBoard = require('./sim-board');
const {ArcSensorsError} = require('./errors');

const defaultSerial = () => (typeof navigator !== 'undefined' && navigator.serial) || null;

const defaultTransportFactory = opts => {
    const {RawReplTransport} = require('./transport');
    return new RawReplTransport(opts);
};

const lastLine = text => String(text).trim()
    .split(/\r?\n/)
    .pop();

const CLEARED = {
    status: 'disconnected', kind: null, profileId: null, boardName: null, machine: null
};

/**
 * Manages the one board of a runtime: a serial MicroPython board or the simulated board.
 */
class ArcBoard extends EventEmitter {
    /**
     * @param {object} [options] - serial, transportFactory, sim, pollIntervalMs, watchWindowMs
     */
    constructor (options) {
        super();
        const opts = options || {};
        this.serial = 'serial' in opts ? opts.serial : defaultSerial();
        this.transportFactory = opts.transportFactory || defaultTransportFactory;
        this.sim = opts.sim || new SimBoard();
        this.pollIntervalMs = opts.pollIntervalMs || 50;
        this.watchWindowMs = opts.watchWindowMs || 500;

        this._state = Object.assign({}, CLEARED, {
            error: null,
            webSerial: !!(this.serial && typeof this.serial.requestPort === 'function')
        });
        this._transport = null;
        this._port = null;
        this._lostPort = null;
        this._connecting = null;
        this._watched = new Map();
        this._levels = {};
        this._pollTimer = null;
        this._polling = false;

        if (this.serial && typeof this.serial.addEventListener === 'function') {
            this.serial.addEventListener('disconnect', e => this._onSerialDisconnect(e));
            this.serial.addEventListener('connect', e => this._onSerialConnect(e));
        }
    }

    getState () {
        return Object.assign({}, this._state, {
            error: this._state.error ? Object.assign({}, this._state.error) : null
        });
    }

    isConnected () {
        return this._state.status === 'connected';
    }

    get profile () {
        return this._state.profileId ? getProfile(this._state.profileId) : PROFILES.pico;
    }

    _setState (patch) {
        Object.assign(this._state, patch);
        this.emit('state', this.getState());
    }

    _errorOf (e) {
        const code = e && e.code ? e.code : 'openFailed';
        const detail = e && (e.detail || e.message) ? (e.detail || e.message) : null;
        return {code, detail};
    }

    // ---- connecting ----

    /**
     * Connect to a serial MicroPython board. Never throws; errors land in state.error.
     * @param {object} [options] - {request = true, port}
     * @returns {Promise<object>} the state
     */
    connectSerial (options) {
        if (this._connecting) return this._connecting;
        const done = () => {
            this._connecting = null;
        };
        this._connecting = this._connectSerial(options || {}).then(
            state => {
                done();
                return state;
            },
            () => {
                done();
                return this.getState();
            }
        );
        return this._connecting;
    }

    async _connectSerial (options) {
        const request = options.request !== false;
        if (!this._state.webSerial) {
            this._setState(Object.assign({}, CLEARED, {error: {code: 'noWebSerial', detail: null}}));
            return this.getState();
        }
        await this._dropCurrent();
        this._setState(Object.assign({}, CLEARED, {status: 'connecting', error: null}));

        const transport = this.transportFactory({serial: this.serial});
        this._transport = transport;
        transport.on('disconnected', info => {
            if (this._transport === transport && info && info.reason === 'lost') {
                this._handleLost(transport);
            }
        });
        try {
            await transport.connect({port: options.port || null, request});
            this._port = transport.port || options.port || null;
            const python = require('./python');
            const identifyCommand = {op: 'identify'};
            const out = await transport.exec(python.pythonFor(identifyCommand, PROFILES.generic),
                {timeoutMs: python.timeoutFor(identifyCommand)});
            if (out.stderr) throw new ArcSensorsError('pythonError', out.stderr, lastLine(out.stderr));
            const identity = python.parseResult(identifyCommand, out.stdout);
            if (!identity || String(identity.implementation).toLowerCase() !== 'micropython') {
                throw new ArcSensorsError('noMicroPython', 'Not MicroPython');
            }
            const pre = await transport.exec(python.PRELUDE, {timeoutMs: python.PRELUDE_TIMEOUT_MS});
            if (pre.stderr) throw new ArcSensorsError('pythonError', pre.stderr, lastLine(pre.stderr));
            if (this._transport !== transport) return this.getState(); // lost meanwhile
            const profile = getProfile(detectProfile(identity.machine));
            this._lostPort = null;
            this._levels = {};
            this._setState({
                status: 'connected',
                kind: 'serial',
                profileId: profile.id,
                boardName: profile.name,
                machine: identity.machine,
                error: null
            });
        } catch (e) {
            if (this._transport === transport) {
                this._transport = null;
                this._port = null;
                Promise.resolve().then(() => transport.disconnect())
                    .catch(() => {});
                this._setState(Object.assign({}, CLEARED, {error: this._errorOf(e)}));
            }
        }
        return this.getState();
    }

    /**
     * Switch to the simulated board.
     * @returns {Promise<object>} the state
     */
    async useSimulated () {
        await this._dropCurrent();
        this._lostPort = null;
        this._levels = {};
        this._setState({
            status: 'connected',
            kind: 'sim',
            profileId: 'sim',
            boardName: PROFILES.sim.name,
            machine: 'Arrow Sensors Junior simulated board',
            error: null
        });
        return this.getState();
    }

    async disconnect () {
        this._lostPort = null;
        await this._dropCurrent();
        this._levels = {};
        this._setState(Object.assign({}, CLEARED, {error: null}));
        return this.getState();
    }

    // Closes a serial transport if any; leaves state to the caller.
    async _dropCurrent () {
        const transport = this._transport;
        this._transport = null;
        this._port = null;
        if (transport) {
            try {
                await transport.disconnect();
            } catch (e) {
                // the port may already be gone
            }
        }
    }

    _handleLost (transport) {
        if (this._transport !== transport) return;
        this._lostPort = this._port || transport.port || this._lostPort;
        this._transport = null;
        this._port = null;
        Promise.resolve().then(() => transport.disconnect())
            .catch(() => {});
        this._levels = {};
        this._setState(Object.assign({}, CLEARED, {error: {code: 'disconnected', detail: null}}));
    }

    // ---- replug ----

    _samePort (a, b) {
        if (!a || !b) return false;
        if (a === b) return true;
        try {
            const ia = a.getInfo && a.getInfo();
            const ib = b.getInfo && b.getInfo();
            return !!(ia && ib &&
                typeof ia.usbVendorId === 'number' && typeof ia.usbProductId === 'number' &&
                ia.usbVendorId === ib.usbVendorId && ia.usbProductId === ib.usbProductId);
        } catch (e) {
            return false;
        }
    }

    _onSerialDisconnect (e) {
        const port = e && (e.port || e.target);
        if (this._transport && this._samePort(port, this._port)) {
            this._handleLost(this._transport);
        }
    }

    _onSerialConnect (e) {
        const port = e && (e.port || e.target);
        if (this._lostPort && this._samePort(port, this._lostPort) && !this._connecting) {
            this.connectSerial({port, request: false});
        }
    }

    // ---- commands ----

    stopAll () {
        if (this._state.kind === 'serial' && this._transport) {
            try {
                Promise.resolve(this._transport.interrupt()).catch(() => {});
            } catch (e) {
                // ignore
            }
        }
    }

    run (command) {
        if (!this.isConnected()) {
            return Promise.reject(new ArcSensorsError('notConnected', 'No board connected'));
        }
        if (this._state.kind === 'sim') return this.sim.run(command);
        const transport = this._transport;
        if (!transport) return Promise.reject(new ArcSensorsError('notConnected', 'No board connected'));
        const python = require('./python');
        const timeoutMs = python.timeoutFor(command);
        return transport.exec(python.pythonFor(command, this.profile), {timeoutMs}).then(out => {
            if (out.stderr) throw new ArcSensorsError('pythonError', out.stderr, lastLine(out.stderr));
            return python.parseResult(command, out.stdout);
        });
    }

    // ---- hat poller ----

    watchPin (pin) {
        this._watched.set(pin, Date.now() + this.watchWindowMs);
        if (!this._pollTimer) {
            this._pollTimer = setInterval(() => this._pollTick(), this.pollIntervalMs);
            if (this._pollTimer.unref) this._pollTimer.unref();
            this._pollTick();
        }
    }

    pinLevel (pin) {
        const v = this._levels[pin];
        return v === 0 || v === 1 ? v : null;
    }

    isPolling () {
        return this._pollTimer !== null;
    }

    _pollTick () {
        const now = Date.now();
        this._watched.forEach((until, pin) => {
            if (until <= now) this._watched.delete(pin);
        });
        if (this._watched.size === 0) {
            clearInterval(this._pollTimer);
            this._pollTimer = null;
            return;
        }
        if (this._polling || !this.isConnected()) return;
        this._polling = true;
        const pins = Array.from(this._watched.keys());
        this.run({op: 'readPins', pins, pull: 'up'}).then(levels => {
            Object.keys(levels || {}).forEach(pin => {
                this._levels[pin] = levels[pin] ? 1 : 0;
            });
        })
            .catch(() => {})
            .then(() => {
                this._polling = false;
            });
    }
}

module.exports = ArcBoard;
module.exports.ArcBoard = ArcBoard;
