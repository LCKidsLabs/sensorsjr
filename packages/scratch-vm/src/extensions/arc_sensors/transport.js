/**
 * Web Serial + MicroPython raw REPL transport for Arrow Sensors Junior.
 *
 * Protocol (MicroPython raw REPL): Ctrl-C Ctrl-C interrupts, Ctrl-A enters raw REPL (banner
 * "raw REPL; CTRL-B to exit\r\n>"), the host sends code then Ctrl-D, the board answers "OK",
 * stdout, Ctrl-D, stderr, Ctrl-D, ">". Ctrl-B returns to the friendly REPL.
 */
const EventEmitter = require('events');
const {ArcSensorsError} = require('./errors');

const CTRL_A = '\x01';
const CTRL_B = '\x02';
const CTRL_C = '\x03';
const CTRL_D = '\x04';
const BANNER = 'raw REPL; CTRL-B to exit\r\n>';
const CHUNK_BYTES = 256;

const sleep = ms => (ms > 0 ? new Promise(resolve => setTimeout(resolve, ms)) : Promise.resolve());

class RawReplTransport extends EventEmitter {
    /**
     * @param {object} options - transport options.
     * @param {object} options.serial - navigator.serial or a stand-in.
     * @param {number} [options.baudRate] - serial speed.
     * @param {number} [options.enterTimeoutMs] - how long to wait for the raw REPL banner.
     * @param {number} [options.defaultTimeoutMs] - default per-command timeout.
     * @param {number} [options.settleMs] - pause after Ctrl-C before discarding input.
     * @param {number} [options.chunkDelayMs] - pause between 256-byte writes.
     */
    constructor ({
        serial,
        baudRate = 115200,
        enterTimeoutMs = 3000,
        defaultTimeoutMs = 2000,
        settleMs = 100,
        chunkDelayMs = 10
    } = {}) {
        super();
        this.serial = serial;
        this.baudRate = baudRate;
        this.enterTimeoutMs = enterTimeoutMs;
        this.defaultTimeoutMs = defaultTimeoutMs;
        this.settleMs = settleMs;
        this.chunkDelayMs = chunkDelayMs;

        this._port = null;
        this._reader = null;
        this._writer = null;
        this._readLoop = null;
        this._connected = false;
        this._closing = false;
        this._buf = '';
        this._waiters = [];
        this._queue = [];
        this._busy = false;
        this._needsReenter = false;
        this._gen = 0;
        this._encoder = new TextEncoder();
        this._onPortDisconnect = () => this._handleEnd();
    }

    static isSupported (serial) {
        return !!serial && typeof serial.requestPort === 'function';
    }

    get connected () {
        return this._connected;
    }

    get port () {
        return this._port;
    }

    async connect ({port = null, request = true} = {}) {
        if (this._connected) return;
        if (!RawReplTransport.isSupported(this.serial)) {
            throw new ArcSensorsError('noWebSerial', 'This browser has no Web Serial');
        }
        let chosen = port;
        if (!chosen) {
            let known = [];
            try {
                known = (await this.serial.getPorts()) || [];
            } catch (e) {
                known = [];
            }
            chosen = known[0] || null;
        }
        if (!chosen) {
            if (!request) throw new ArcSensorsError('notConnected', 'No board is available');
            try {
                chosen = await this.serial.requestPort({});
            } catch (e) {
                if (e && e.name === 'NotFoundError') throw new ArcSensorsError('cancelled', 'No port chosen');
                throw new ArcSensorsError('openFailed', e && e.message, e && e.message);
            }
        }

        try {
            await chosen.open({baudRate: this.baudRate});
        } catch (e) {
            const name = e && e.name;
            if (name === 'NetworkError' || name === 'InvalidStateError') {
                throw new ArcSensorsError('portBusy', 'The port is in use', e && e.message);
            }
            throw new ArcSensorsError('openFailed', e && e.message, e && e.message);
        }

        this._port = chosen;
        this._closing = false;
        this._buf = '';
        this._needsReenter = false;
        this._gen++;
        try {
            this._writer = chosen.writable.getWriter();
            this._reader = chosen.readable.getReader();
        } catch (e) {
            await this._teardown();
            throw new ArcSensorsError('openFailed', e && e.message, e && e.message);
        }
        if (typeof chosen.addEventListener === 'function') {
            chosen.addEventListener('disconnect', this._onPortDisconnect);
        }
        this._readLoop = this._startReadLoop(this._reader);

        try {
            // A board that resets when the port opens (ESP32 via DTR/RTS) swallows the first try.
            for (let attempt = 0; ; attempt++) {
                await this._write(`\r${CTRL_C}${CTRL_C}`);
                await sleep(this.settleMs);
                this._buf = '';
                await this._write(CTRL_A);
                try {
                    await this._expect(BANNER, this.enterTimeoutMs);
                    break;
                } catch (err) {
                    if (attempt >= 1 || !(err instanceof ArcSensorsError) || err.code !== 'timeout') throw err;
                }
            }
        } catch (e) {
            await this._teardown();
            if (e instanceof ArcSensorsError && e.code === 'timeout') {
                throw new ArcSensorsError('noMicroPython', 'The board did not enter the raw REPL');
            }
            throw e;
        }
        this._connected = true;
        this.emit('connected', {port: chosen});
    }

    async disconnect () {
        if (!this._port) return;
        const wasConnected = this._connected;
        this._closing = true;
        this.interrupt();
        if (wasConnected) {
            try {
                await this._write(CTRL_B);
            } catch (e) {
                // the port may be gone
            }
        }
        await this._teardown();
        if (wasConnected) this.emit('disconnected', {reason: 'user'});
    }

    /**
     * Run Python source on the board.
     * @param {string} code - source text.
     * @param {object} [options] - {timeoutMs}.
     * @returns {Promise<{stdout: string, stderr: string}>} what the board printed.
     */
    exec (code, {timeoutMs} = {}) {
        if (!this._connected) {
            return Promise.reject(new ArcSensorsError('notConnected', 'No board is connected'));
        }
        return new Promise((resolve, reject) => {
            this._queue.push({
                // An empty buffer followed by Ctrl-D would soft-reset the board.
                code: String(code).trim() === '' ? 'pass' : String(code),
                timeoutMs: timeoutMs || this.defaultTimeoutMs,
                resolve,
                reject
            });
            this._pump();
        });
    }

    /**
     * Like exec, but rejects with pythonError when the board wrote to stderr.
     * @param {string} code - source text.
     * @param {object} [options] - {timeoutMs}.
     * @returns {Promise<{stdout: string, stderr: string}>} what the board printed.
     */
    async execChecked (code, options) {
        const result = await this.exec(code, options);
        if (result.stderr.trim() !== '') {
            throw RawReplTransport.errorFromStderr(result.stderr);
        }
        return result;
    }

    static errorFromStderr (stderr) {
        const lines = String(stderr).split(/\r?\n/)
            .map(line => line.trim())
            .filter(line => line !== '');
        const last = lines.length ? lines[lines.length - 1] : '';
        return new ArcSensorsError('pythonError', last || 'Python error', last);
    }

    /**
     * Send Ctrl-C now and reject the in-flight and queued commands with `interrupted`.
     * @returns {Promise<void>} resolves when the Ctrl-C was written.
     */
    interrupt () {
        this._gen++;
        this._needsReenter = true;
        const queued = this._queue.splice(0);
        queued.forEach(item => item.reject(new ArcSensorsError('interrupted', 'The command was interrupted')));
        this._rejectWaiters(new ArcSensorsError('interrupted', 'The command was interrupted'));
        if (!this._writer) return Promise.resolve();
        return this._write(CTRL_C).catch(() => {});
    }

    // ---- internals -------------------------------------------------------------------------

    _startReadLoop (reader) {
        const decoder = new TextDecoder('utf-8');
        return (async () => {
            try {
                for (;;) {
                    const {value, done} = await reader.read();
                    if (done) break;
                    if (value && value.length) {
                        this._buf += decoder.decode(value, {stream: true});
                        this._notify();
                    }
                }
            } catch (e) {
                // the stream errored: the port went away
            }
            this._handleEnd();
        })();
    }

    _notify () {
        for (let i = 0; i < this._waiters.length;) {
            const waiter = this._waiters[i];
            const idx = this._buf.indexOf(waiter.marker);
            if (idx >= 0) {
                const before = this._buf.slice(0, idx);
                this._buf = this._buf.slice(idx + waiter.marker.length);
                this._waiters.splice(i, 1);
                clearTimeout(waiter.timer);
                waiter.resolve(before);
            } else {
                i++;
            }
        }
    }

    _expect (marker, timeoutMs) {
        return new Promise((resolve, reject) => {
            const waiter = {marker, resolve, reject, timer: null};
            waiter.timer = setTimeout(() => {
                const i = this._waiters.indexOf(waiter);
                if (i >= 0) this._waiters.splice(i, 1);
                reject(new ArcSensorsError('timeout', `No answer within ${timeoutMs} ms`));
            }, Math.max(1, timeoutMs));
            this._waiters.push(waiter);
            this._notify();
        });
    }

    _rejectWaiters (error) {
        this._waiters.splice(0).forEach(waiter => {
            clearTimeout(waiter.timer);
            waiter.reject(error);
        });
    }

    async _write (text) {
        if (!this._writer) throw new ArcSensorsError('notConnected', 'No board is connected');
        try {
            await this._writer.write(this._encoder.encode(text));
        } catch (e) {
            throw new ArcSensorsError('disconnected', 'The board stopped answering', e && e.message);
        }
    }

    _handleEnd () {
        if (this._closing) return;
        this._rejectWaiters(new ArcSensorsError('disconnected', 'The board was disconnected'));
        if (!this._connected) return;
        this._teardown().then(() => this.emit('disconnected', {reason: 'lost'}));
    }

    async _teardown () {
        this._closing = true;
        this._connected = false;
        this._gen++;
        this._rejectWaiters(new ArcSensorsError('disconnected', 'The board was disconnected'));
        this._queue.splice(0).forEach(item =>
            item.reject(new ArcSensorsError('disconnected', 'The board was disconnected')));
        const port = this._port;
        const reader = this._reader;
        const writer = this._writer;
        const loop = this._readLoop;
        this._port = null;
        this._reader = null;
        this._writer = null;
        this._readLoop = null;
        if (port && typeof port.removeEventListener === 'function') {
            port.removeEventListener('disconnect', this._onPortDisconnect);
        }
        if (reader) {
            try {
                await reader.cancel();
            } catch (e) {
                // already errored
            }
        }
        if (loop) await loop;
        if (reader) {
            try {
                reader.releaseLock();
            } catch (e) {
                // ignore
            }
        }
        if (writer) {
            try {
                writer.releaseLock();
            } catch (e) {
                // ignore
            }
        }
        if (port) {
            try {
                await port.close();
            } catch (e) {
                // the device may already be gone
            }
        }
        this._buf = '';
        this._needsReenter = false;
    }

    async _pump () {
        if (this._busy) return;
        this._busy = true;
        try {
            while (this._queue.length && this._connected) {
                await this._run(this._queue.shift());
            }
        } finally {
            this._busy = false;
        }
    }

    _check (gen) {
        if (gen !== this._gen) {
            throw new ArcSensorsError(this._connected ? 'interrupted' : 'disconnected', 'The command was cancelled');
        }
    }

    async _run (item) {
        const gen = this._gen;
        const deadline = Date.now() + item.timeoutMs;
        const left = () => Math.max(1, deadline - Date.now());
        try {
            if (this._needsReenter) {
                await sleep(this.settleMs);
                this._check(gen);
                this._buf = '';
                await this._write(CTRL_A);
                await this._expect(BANNER, this.enterTimeoutMs);
                this._needsReenter = false;
            }
            this._check(gen);
            this._buf = '';
            const bytes = this._encoder.encode(item.code);
            for (let i = 0; i < bytes.length; i += CHUNK_BYTES) {
                if (i > 0) await sleep(this.chunkDelayMs);
                this._check(gen);
                if (!this._writer) throw new ArcSensorsError('disconnected', 'The board was disconnected');
                try {
                    await this._writer.write(bytes.slice(i, i + CHUNK_BYTES));
                } catch (e) {
                    throw new ArcSensorsError('disconnected', 'The board stopped answering', e && e.message);
                }
            }
            this._check(gen);
            await this._write(CTRL_D);
            await this._expect('OK', left());
            const stdout = await this._expect(CTRL_D, left());
            const stderr = await this._expect(CTRL_D, left());
            await this._expect('>', left());
            item.resolve({stdout, stderr});
        } catch (e) {
            if (e instanceof ArcSensorsError && e.code === 'timeout') {
                this._needsReenter = true;
                if (this._writer) this._write(CTRL_C).catch(() => {});
                if (this.listenerCount('error') > 0) this.emit('error', e);
            }
            item.reject(e);
        }
    }
}

module.exports = RawReplTransport;
module.exports.RawReplTransport = RawReplTransport;
