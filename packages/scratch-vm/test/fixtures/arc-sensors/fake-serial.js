/**
 * A navigator.serial stand-in driven by a transcript, for the Arrow Sensors Junior tests.
 *
 * Transcript: {description, exchanges: [{host, match, board}]}. The fake port collects the bytes the
 * host writes. It looks at them only after a write that ends in a raw REPL control byte (Ctrl-A..D),
 * the way a real board only acts on Ctrl-C/Ctrl-A/Ctrl-D. When the bytes written since the previous
 * exchange satisfy the next exchange's `host` (`match`: 'contains' (default), 'exact' or 'regex'),
 * it emits `board` (a string, or an array of strings sent as separate chunks; null = no reply).
 * Bytes left over after the last exchange are ignored.
 */
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

const namedError = (name, message) => {
    const error = new Error(message || name);
    error.name = name;
    return error;
};

const matches = (exchange, pending) => {
    const mode = exchange.match || 'contains';
    if (mode === 'exact') return pending === exchange.host;
    if (mode === 'regex') return new RegExp(exchange.host).test(pending);
    return pending.indexOf(exchange.host) >= 0;
};

class FakePort {
    /**
     * @param {object} [options] - {transcript, info}.
     */
    constructor (options = {}) {
        this.transcript = options.transcript || {exchanges: []};
        this.info = options.info || {usbVendorId: 0x2e8a, usbProductId: 0x0005};
        this.exchanges = this.transcript.exchanges.slice();
        this.index = 0;
        this.pending = '';
        this.hostLog = [];
        this.openOptions = null;
        this.isOpen = false;
        this.lost = false;
        this.readable = null;
        this.writable = null;
        this._openError = null;
        this._controller = null;
        this._chain = Promise.resolve();
        this._listeners = {};
    }

    getInfo () {
        return Object.assign({}, this.info);
    }

    failOpenWith (name) {
        this._openError = name;
    }

    open (options) {
        if (this._openError) return Promise.reject(namedError(this._openError, 'open failed'));
        if (this.isOpen) return Promise.reject(namedError('InvalidStateError', 'already open'));
        this.openOptions = options;
        this.isOpen = true;
        this.lost = false;
        this.readable = new ReadableStream({
            start: controller => {
                this._controller = controller;
            }
        });
        this.writable = new WritableStream({
            write: chunk => this._onHost(chunk)
        });
        return Promise.resolve();
    }

    close () {
        if ((this.readable && this.readable.locked) || (this.writable && this.writable.locked)) {
            return Promise.reject(new TypeError('Cannot close a port with locked streams'));
        }
        this.isOpen = false;
        this.readable = null;
        this.writable = null;
        this._controller = null;
        return Promise.resolve();
    }

    addEventListener (type, listener) {
        (this._listeners[type] = this._listeners[type] || []).push(listener);
    }

    removeEventListener (type, listener) {
        this._listeners[type] = (this._listeners[type] || []).filter(l => l !== listener);
    }

    dispatch (type) {
        (this._listeners[type] || []).slice().forEach(listener => listener({type, target: this}));
    }

    /**
     * Emit board bytes now, as if the board printed them (test helper).
     * @param {string|string[]} text - one chunk or several.
     */
    emit (text) {
        (Array.isArray(text) ? text : [text]).forEach(chunk => {
            this._chain = this._chain
                .then(() => new Promise(resolve => setTimeout(resolve, 0)))
                .then(() => {
                    if (this._controller && !this.lost) this._controller.enqueue(encoder.encode(chunk));
                });
        });
    }

    /** The device vanished: the read stream errors. */
    lose () {
        this.lost = true;
        if (this._controller) {
            try {
                this._controller.error(namedError('NetworkError', 'The device has been lost'));
            } catch (e) {
                this.lost = !!e; // the stream was already closed
            }
        }
    }

    /** All host writes so far, joined. */
    get written () {
        return this.hostLog.join('');
    }

    _onHost (chunk) {
        const text = decoder.decode(chunk, {stream: true});
        this.hostLog.push(text);
        this.pending += text;
        // eslint-disable-next-line no-control-regex
        if (!/[\x01-\x04]$/.test(text)) return;
        const exchange = this.exchanges[this.index];
        if (!exchange || !matches(exchange, this.pending)) return;
        this.index++;
        this.pending = '';
        if (exchange.board !== null && exchange.board !== undefined) this.emit(exchange.board);
    }
}

class FakeSerial {
    /**
     * @param {object} [options] - {ports: [FakePort], requestPortResult: FakePort, requestError: name}.
     */
    constructor (options = {}) {
        this.ports = (options.ports || []).slice();
        this.requestPortResult = options.requestPortResult || null;
        this.requestError = options.requestError || null;
        this.requestCount = 0;
        this._listeners = {};
    }

    getPorts () {
        return Promise.resolve(this.ports.slice());
    }

    requestPort () {
        this.requestCount++;
        if (this.requestError) return Promise.reject(namedError(this.requestError, 'no port'));
        if (!this.requestPortResult) return Promise.reject(namedError('NotFoundError', 'no port'));
        return Promise.resolve(this.requestPortResult);
    }

    addEventListener (type, listener) {
        (this._listeners[type] = this._listeners[type] || []).push(listener);
    }

    removeEventListener (type, listener) {
        this._listeners[type] = (this._listeners[type] || []).filter(l => l !== listener);
    }

    dispatch (type, port) {
        (this._listeners[type] || []).slice().forEach(listener => listener({type, target: port}));
    }

    plug (port) {
        if (this.ports.indexOf(port) < 0) this.ports.push(port);
        this.dispatch('connect', port);
    }

    unplug (port) {
        this.ports = this.ports.filter(p => p !== port);
        port.lose();
        port.dispatch('disconnect');
        this.dispatch('disconnect', port);
    }
}

module.exports = {FakeSerial, FakePort};
