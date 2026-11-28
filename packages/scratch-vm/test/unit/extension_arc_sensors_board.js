const {test} = require('tap');
const EventEmitter = require('events');
const ArcBoard = require('../../src/extensions/arc_sensors/board');
const SimBoard = require('../../src/extensions/arc_sensors/sim-board');
const {PROFILES, detectProfile, getProfile} = require('../../src/extensions/arc_sensors/profiles');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/** A scripted stand-in for RawReplTransport. */
class FakeTransport extends EventEmitter {
    constructor (script) {
        super();
        this.script = script;
        this.connected = false;
        this.port = null;
        this.execs = [];
        this.interrupted = 0;
        this.disconnects = 0;
    }

    async connect (opts) {
        if (this.script.connectError) throw this.script.connectError;
        this.connectOpts = opts;
        this.port = opts.port || this.script.port || {name: 'port'};
        this.connected = true;
    }

    async disconnect () {
        this.disconnects++;
        this.connected = false;
    }

    async exec (code) {
        this.execs.push(code);
        const n = this.execs.length;
        if (n === 1) {
            return {
                stdout: `${JSON.stringify({
                    machine: this.script.machine,
                    implementation: this.script.implementation || 'micropython'
                })}\r\n`,
                stderr: ''
            };
        }
        if (n === 2) return {stdout: '', stderr: ''};
        return this.script.reply ? this.script.reply(code) : {stdout: 'null\r\n', stderr: ''};
    }

    interrupt () {
        this.interrupted++;
    }
}

class FakeSerial extends EventEmitter {
    requestPort () {
        return Promise.resolve({});
    }
    addEventListener (name, fn) {
        this.on(name, fn);
    }
}

const makeBoard = (script, extra) => {
    const serial = new FakeSerial();
    const transports = [];
    const board = new ArcBoard(Object.assign({
        serial,
        transportFactory: () => {
            const t = new FakeTransport(script);
            transports.push(t);
            return t;
        }
    }, extra));
    return {board, serial, transports};
};

test('detectProfile on real machine strings', t => {
    t.equal(detectProfile('Raspberry Pi Pico with RP2040'), 'pico');
    t.equal(detectProfile('Raspberry Pi Pico W with RP2040'), 'picow');
    t.equal(detectProfile('Raspberry Pi Pico2 with RP2350'), 'pico2');
    t.equal(detectProfile('Raspberry Pi Pico 2 W with RP2350'), 'pico2w');
    t.equal(detectProfile('Generic ESP32 module with ESP32'), 'generic');
    t.equal(detectProfile('ESP32C3 module with ESP32C3'), 'generic');
    t.equal(detectProfile(null), 'generic');
    t.end();
});

test('profiles shape', t => {
    t.equal(getProfile('picow').led, 'LED');
    t.equal(getProfile('pico').led, 25);
    t.equal(getProfile('nonsense').id, 'generic');
    t.equal(PROFILES.pico.pinLabel(5), 'GP5');
    t.equal(PROFILES.generic.pinLabel(5), '5');
    t.ok(PROFILES.pico.digitalPins.includes(25));
    t.notOk(PROFILES.pico2.digitalPins.includes(25));
    t.equal(PROFILES.generic.analogPins.length, 40);
    t.end();
});

test('connectSerial: connecting -> connected, profile detected', async t => {
    const {board, transports} = makeBoard({machine: 'Raspberry Pi Pico W with RP2040'});
    const seen = [];
    board.on('state', s => seen.push(s.status));
    t.equal(board.getState().status, 'disconnected');
    t.equal(board.getState().webSerial, true);
    t.equal(board.profile.id, 'pico');
    const state = await board.connectSerial();
    t.same(seen, ['connecting', 'connected']);
    t.equal(state.status, 'connected');
    t.equal(state.kind, 'serial');
    t.equal(state.profileId, 'picow');
    t.equal(state.boardName, 'Pico W');
    t.equal(state.machine, 'Raspberry Pi Pico W with RP2040');
    t.equal(state.error, null);
    t.ok(board.isConnected());
    t.equal(board.profile.id, 'picow');
    t.equal(transports[0].execs.length, 2, 'identify and prelude');
    t.equal(transports[0].connectOpts.request, true);
    t.end();
});

test('connectSerial: generic machine', async t => {
    const {board} = makeBoard({machine: 'ESP32C3 module with ESP32C3'});
    const state = await board.connectSerial();
    t.equal(state.profileId, 'generic');
    t.equal(state.boardName, 'MicroPython board');
    t.end();
});

test('connectSerial: errors land in state.error', async t => {
    for (const code of ['portBusy', 'cancelled', 'openFailed', 'noMicroPython']) {
        const err = Object.assign(new Error(`${code} happened`), {code, detail: `d-${code}`});
        const {board, transports} = makeBoard({connectError: err});
        const state = await board.connectSerial();
        t.equal(state.status, 'disconnected', code);
        t.equal(state.kind, null);
        t.equal(state.error.code, code);
        t.equal(state.error.detail, `d-${code}`);
        await wait(0);
        t.ok(transports[0].disconnects >= 1, 'transport closed after failure');
        t.notOk(board.isConnected());
    }
    t.end();
});

test('connectSerial: non-micropython implementation is noMicroPython', async t => {
    const {board} = makeBoard({machine: 'Something', implementation: 'circuitpython'});
    const state = await board.connectSerial();
    t.equal(state.error.code, 'noMicroPython');
    t.equal(state.status, 'disconnected');
    t.end();
});

test('connectSerial: noWebSerial when serial is null', async t => {
    const board = new ArcBoard({serial: null});
    t.equal(board.getState().webSerial, false);
    const state = await board.connectSerial();
    t.equal(state.error.code, 'noWebSerial');
    t.equal(state.status, 'disconnected');
    t.end();
});

test('a successful connect clears an earlier error', async t => {
    const script = {connectError: Object.assign(new Error('busy'), {code: 'portBusy'}),
        machine: 'Raspberry Pi Pico with RP2040'};
    const {board} = makeBoard(script);
    await board.connectSerial();
    t.equal(board.getState().error.code, 'portBusy');
    delete script.connectError;
    await board.connectSerial();
    t.equal(board.getState().error, null);
    t.equal(board.getState().profileId, 'pico');
    t.end();
});

test('useSimulated, run on sim, disconnect', async t => {
    const {board, transports} = makeBoard({machine: 'Raspberry Pi Pico with RP2040'});
    await board.connectSerial();
    const state = await board.useSimulated();
    t.equal(state.kind, 'sim');
    t.equal(state.profileId, 'sim');
    t.equal(state.status, 'connected');
    t.ok(transports[0].disconnects >= 1, 'serial dropped when the simulated board is used');
    t.ok(board.sim instanceof SimBoard);
    t.equal(await board.run({op: 'temperature'}), 22);
    const after = await board.disconnect();
    t.equal(after.status, 'disconnected');
    t.equal(after.kind, null);
    t.equal(board.profile.id, 'pico');
    t.end();
});

test('connectSerial from the simulated board drops the sim', async t => {
    const {board} = makeBoard({machine: 'Raspberry Pi Pico with RP2040'});
    await board.useSimulated();
    const state = await board.connectSerial();
    t.equal(state.kind, 'serial');
    t.end();
});

test('run rejects notConnected when disconnected', async t => {
    const board = new ArcBoard({serial: null});
    try {
        await board.run({op: 'temperature'});
        t.fail('should reject');
    } catch (e) {
        t.equal(e.code, 'notConnected');
    }
    t.end();
});

test('stopAll interrupts a serial board only', async t => {
    const {board, transports} = makeBoard({machine: 'Raspberry Pi Pico with RP2040'});
    board.stopAll();
    await board.connectSerial();
    board.stopAll();
    t.equal(transports[0].interrupted, 1);
    await board.useSimulated();
    board.stopAll();
    t.equal(transports[0].interrupted, 1);
    t.end();
});

test('serial run goes through the transport', async t => {
    const {board, transports} = makeBoard({
        machine: 'Raspberry Pi Pico with RP2040',
        reply: () => ({stdout: '{"15": 0}\r\n', stderr: ''})
    });
    await board.connectSerial();
    const levels = await board.run({op: 'readPins', pins: [15], pull: 'up'});
    t.equal(Number(levels[15]), 0);
    t.equal(transports[0].execs.length, 3);
    t.end();
});

test('serial pythonError from stderr', async t => {
    const {board} = makeBoard({
        machine: 'Raspberry Pi Pico with RP2040',
        reply: () => ({stdout: '', stderr: 'Traceback\r\nValueError: bad pin\r\n'})
    });
    await board.connectSerial();
    try {
        await board.run({op: 'temperature'});
        t.fail('should reject');
    } catch (e) {
        t.equal(e.code, 'pythonError');
        t.equal(e.detail, 'ValueError: bad pin');
    }
    t.end();
});

test('replug: disconnect then connect events reconnect the same port', async t => {
    const port = {getInfo: () => ({usbVendorId: 0x2e8a, usbProductId: 5})};
    const {board, serial, transports} = makeBoard({machine: 'Raspberry Pi Pico with RP2040', port});
    await board.connectSerial();
    t.equal(transports.length, 1);

    serial.emit('disconnect', {target: port});
    let state = board.getState();
    t.equal(state.status, 'disconnected');
    t.equal(state.error.code, 'disconnected');

    // a different port is ignored
    serial.emit('connect', {target: {getInfo: () => ({usbVendorId: 1, usbProductId: 2})}});
    await wait(10);
    t.equal(transports.length, 1);

    // a new object with the same vendor/product reconnects, without a chooser
    const again = {getInfo: () => ({usbVendorId: 0x2e8a, usbProductId: 5})};
    serial.emit('connect', {target: again});
    await wait(20);
    state = board.getState();
    t.equal(transports.length, 2);
    t.equal(transports[1].connectOpts.request, false);
    t.equal(transports[1].connectOpts.port, again);
    t.equal(state.status, 'connected');
    t.equal(state.error, null);
    t.end();
});

test('replug: transport lost event also disconnects and replug reconnects', async t => {
    const port = {};
    const {board, serial, transports} = makeBoard({machine: 'Raspberry Pi Pico with RP2040', port});
    await board.connectSerial();
    transports[0].emit('disconnected', {reason: 'lost'});
    t.equal(board.getState().error.code, 'disconnected');
    serial.emit('connect', {target: port});
    await wait(20);
    t.equal(board.getState().status, 'connected');
    t.end();
});

test('a user disconnect forgets the port', async t => {
    const port = {};
    const {board, serial, transports} = makeBoard({machine: 'Raspberry Pi Pico with RP2040', port});
    await board.connectSerial();
    await board.disconnect();
    serial.emit('connect', {target: port});
    await wait(20);
    t.equal(transports.length, 1);
    t.equal(board.getState().status, 'disconnected');
    t.end();
});

test('hat poller: polls while watched, stops after the window', async t => {
    const {board} = makeBoard({}, {pollIntervalMs: 10, watchWindowMs: 60});
    await board.useSimulated();
    t.equal(board.pinLevel(15), null);
    t.notOk(board.isPolling());
    board.watchPin(15);
    t.ok(board.isPolling());
    await wait(40);
    t.equal(board.pinLevel(15), 1);
    board.sim.set({buttonPressed: true});
    await wait(30);
    t.equal(board.pinLevel(15), 0);
    // keep it alive past the first window
    board.watchPin(15);
    await wait(20);
    t.ok(board.isPolling());
    await wait(120);
    t.notOk(board.isPolling(), 'stopped once nothing is watched');
    t.end();
});

test('hat poller default constants are 50 ms / 500 ms', t => {
    const board = new ArcBoard({serial: null});
    t.equal(board.pollIntervalMs, 50);
    t.equal(board.watchWindowMs, 500);
    t.end();
});

test('sim board emits change and merges nested patches', t => {
    const sim = new SimBoard();
    let changes = 0;
    sim.on('change', () => changes++);
    sim.set({analog: {27: 80}, switches: {14: true}, temperatureC: 30});
    const s = sim.getState();
    t.equal(changes, 1);
    t.same(s.analog, {26: 50, 27: 80, 28: 75});
    t.same(s.switches, {14: true, 16: false});
    t.equal(s.temperatureC, 30);
    t.end();
});

test('sim board: distance follows set, and pin writes never touch the inputs', async t => {
    const sim = new SimBoard();
    t.equal(await sim.run({op: 'distance', trig: 16, echo: 17}), 50);
    sim.set({distanceCm: 7});
    t.equal(await sim.run({op: 'distance', trig: 16, echo: 17}), 7);
    for (const pin of [12, 13, 14]) {
        await sim.run({op: 'digitalWrite', pin, value: 1});
    }
    const s = sim.getState();
    t.same(Object.keys(s.outputs).map(Number), [12, 13, 14]);
    t.same(s.switches, {14: false, 16: false});
    t.equal(await sim.run({op: 'digitalRead', pin: 14, pull: 'none'}), 0);
    sim.set({outputs: {12: {mode: 'digital', value: 0}}});
    t.same(sim.getState().outputs[12], {mode: 'digital', value: 1}, 'set() cannot overwrite outputs');
    t.end();
});
