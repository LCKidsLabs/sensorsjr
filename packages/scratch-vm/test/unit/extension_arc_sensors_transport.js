const {test} = require('tap');
const {RawReplTransport} = require('../../src/extensions/arc_sensors/transport');
const {ArcSensorsError, ERROR_CODES} = require('../../src/extensions/arc_sensors/errors');
const {pythonFor, parseResult, PRELUDE} = require('../../src/extensions/arc_sensors/python');
const {FakeSerial, FakePort} = require('../fixtures/arc-sensors/fake-serial');

const picoW = require('../fixtures/arc-sensors/connect-picow.json');
const FAST = {settleMs: 1, chunkDelayMs: 0, enterTimeoutMs: 200, defaultTimeoutMs: 200};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const clone = value => JSON.parse(JSON.stringify(value));
const codeOf = async promise => {
    try {
        await promise;
    } catch (e) {
        return e.code;
    }
    return null;
};

/**
 * @param {object} transcript - transcript for the fake port.
 * @param {object} [options] - extra transport options.
 * @returns {object} {port, serial, transport}
 */
const setup = (transcript, options = {}) => {
    const port = new FakePort({transcript});
    const serial = new FakeSerial({ports: [port]});
    const transport = new RawReplTransport(Object.assign({serial}, FAST, options));
    return {port, serial, transport};
};

test('errors: ArcSensorsError and ERROR_CODES', t => {
    const e = new ArcSensorsError('pythonError', 'bad', 'NameError: x');
    t.ok(e instanceof Error);
    t.equal(e.code, 'pythonError');
    t.equal(e.message, 'bad');
    t.equal(e.detail, 'NameError: x');
    t.equal(new ArcSensorsError('timeout').message, 'timeout');
    t.same(ERROR_CODES, [
        'noWebSerial', 'cancelled', 'portBusy', 'openFailed', 'noMicroPython',
        'timeout', 'interrupted', 'notConnected', 'disconnected', 'pythonError'
    ]);
    t.end();
});

test('isSupported', t => {
    t.equal(RawReplTransport.isSupported(null), false);
    t.equal(RawReplTransport.isSupported({}), false);
    t.equal(RawReplTransport.isSupported(new FakeSerial()), true);
    t.end();
});

test('connect: enters the raw REPL and emits connected', async t => {
    const {port, transport} = setup(picoW);
    const events = [];
    transport.on('connected', e => events.push(e));
    t.equal(transport.connected, false);
    t.equal(transport.port, null);
    await transport.connect();
    t.equal(transport.connected, true);
    t.equal(transport.port, port);
    t.equal(events.length, 1);
    t.equal(events[0].port, port);
    t.same(port.openOptions, {baudRate: 115200});
    t.same(port.hostLog.slice(0, 2), ['\r\x03\x03', '\x01']);
    await transport.disconnect();
});

test('connect: a port given is used; getPorts next; requestPort last', async t => {
    const given = new FakePort({transcript: picoW});
    const known = new FakePort({transcript: picoW});
    const requested = new FakePort({transcript: picoW});

    let serial = new FakeSerial({ports: [known], requestPortResult: requested});
    let transport = new RawReplTransport(Object.assign({serial}, FAST));
    await transport.connect({port: given});
    t.equal(transport.port, given);
    t.equal(serial.requestCount, 0);
    await transport.disconnect();

    transport = new RawReplTransport(Object.assign({serial}, FAST));
    await transport.connect();
    t.equal(transport.port, known);
    t.equal(serial.requestCount, 0);
    await transport.disconnect();

    serial = new FakeSerial({ports: [], requestPortResult: requested});
    transport = new RawReplTransport(Object.assign({serial}, FAST));
    await transport.connect();
    t.equal(transport.port, requested);
    t.equal(serial.requestCount, 1);
    await transport.disconnect();
});

test('connect: request false with no known port -> notConnected', async t => {
    const serial = new FakeSerial({ports: [], requestPortResult: new FakePort({transcript: picoW})});
    const transport = new RawReplTransport(Object.assign({serial}, FAST));
    t.equal(await codeOf(transport.connect({request: false})), 'notConnected');
    t.equal(serial.requestCount, 0);
});

test('connect: closing the chooser -> cancelled', async t => {
    const serial = new FakeSerial({ports: [], requestError: 'NotFoundError'});
    const transport = new RawReplTransport(Object.assign({serial}, FAST));
    t.equal(await codeOf(transport.connect()), 'cancelled');
    t.equal(transport.connected, false);
});

test('connect: no Web Serial -> noWebSerial', async t => {
    const transport = new RawReplTransport(Object.assign({serial: null}, FAST));
    t.equal(await codeOf(transport.connect()), 'noWebSerial');
});

test('connect: open() failures map to portBusy / openFailed', async t => {
    for (const [name, code] of [
        ['NetworkError', 'portBusy'],
        ['InvalidStateError', 'portBusy'],
        ['SecurityError', 'openFailed'],
        ['SomethingElse', 'openFailed']
    ]) {
        const {port, transport} = setup(picoW);
        port.failOpenWith(name);
        t.equal(await codeOf(transport.connect()), code, name);
        t.equal(transport.connected, false);
    }
});

test('connect: no raw REPL banner -> noMicroPython and the port is closed', async t => {
    const {port, transport} = setup(require('../fixtures/arc-sensors/no-micropython.json'), {enterTimeoutMs: 40});
    t.equal(await codeOf(transport.connect()), 'noMicroPython');
    t.equal(transport.connected, false);
    t.equal(port.isOpen, false);
});

test('exec: identify over the Pico W transcript, then the prelude', async t => {
    const {transport} = setup(clone(picoW));
    await transport.connect();
    const identify = {op: 'identify'};
    const {stdout, stderr} = await transport.exec(pythonFor(identify, {id: 'pico'}));
    t.equal(stderr, '');
    t.same(parseResult(identify, stdout), {
        machine: 'Raspberry Pi Pico W with RP2040',
        implementation: 'micropython'
    });
    const prelude = await transport.exec(PRELUDE);
    t.same(prelude, {stdout: '', stderr: ''});
    const temp = await transport.exec(pythonFor({op: 'temperature'}, {id: 'picow', hasTemperature: true}));
    t.equal(parseResult({op: 'temperature'}, temp.stdout), 23.1);
    await transport.disconnect();
});

test('exec: a reply split into many small chunks', async t => {
    const transcript = clone(picoW);
    transcript.exchanges = transcript.exchanges.slice(0, 2);
    transcript.exchanges.push({host: 'chunky', board: ['O', 'K1', '2', '\r\n', '\x04', '', '\x04', '>']});
    const {transport} = setup(transcript);
    await transport.connect();
    const result = await transport.exec('chunky()');
    t.same(result, {stdout: '12\r\n', stderr: ''});
    await transport.disconnect();
});

test('exec: stderr comes back; execChecked maps it to pythonError', async t => {
    const transcript = require('../fixtures/arc-sensors/exec-error.json');
    const {transport} = setup(clone(transcript));
    await transport.connect();
    const result = await transport.exec('boom()');
    t.equal(result.stdout, '');
    t.match(result.stderr, /NameError: name 'boom' isn't defined/);
    await transport.disconnect();

    const second = setup(clone(transcript));
    await second.transport.connect();
    try {
        await second.transport.execChecked('boom()');
        t.fail('should reject');
    } catch (e) {
        t.equal(e.code, 'pythonError');
        t.equal(e.detail, 'NameError: name \'boom\' isn\'t defined');
    }
    await second.transport.disconnect();
});

test('exec: long code goes out in chunks of at most 256 bytes, then Ctrl-D', async t => {
    const transcript = clone(picoW);
    transcript.exchanges = transcript.exchanges.slice(0, 2);
    transcript.exchanges.push({host: '#####', board: 'OK\x04\x04>'});
    const {port, transport} = setup(transcript);
    await transport.connect();
    const code = `x = 1\n${'#'.repeat(600)}`;
    await transport.exec(code);
    const writes = port.hostLog.slice(2);
    t.equal(writes[writes.length - 1], '\x04');
    const body = writes.slice(0, -1);
    t.ok(body.length >= 3);
    t.ok(body.every(w => Buffer.byteLength(w) <= 256));
    t.equal(body.join(''), code);
    await transport.disconnect();
});

test('exec: empty code is never sent as a bare Ctrl-D', async t => {
    const transcript = clone(picoW);
    transcript.exchanges = transcript.exchanges.slice(0, 2);
    transcript.exchanges.push({host: 'pass', board: 'OK\x04\x04>'});
    const {port, transport} = setup(transcript);
    await transport.connect();
    await transport.exec('   ');
    t.same(port.hostLog.slice(2), ['pass', '\x04']);
    await transport.disconnect();
});

test('exec: commands run one at a time, in order', async t => {
    const transcript = clone(picoW);
    transcript.exchanges = transcript.exchanges.slice(0, 2);
    transcript.exchanges.push({host: 'first', board: 'OK1\x04\x04>'});
    transcript.exchanges.push({host: 'second', board: 'OK2\x04\x04>'});
    transcript.exchanges.push({host: 'third', board: 'OK3\x04\x04>'});
    const {port, transport} = setup(transcript);
    await transport.connect();
    const results = await Promise.all(['first()', 'second()', 'third()'].map(code => transport.exec(code)));
    t.same(results.map(r => r.stdout), ['1', '2', '3']);
    const sent = port.hostLog.slice(2).filter(w => w !== '\x04');
    t.same(sent, ['first()', 'second()', 'third()']);
    await transport.disconnect();
});

test('exec: not connected -> notConnected', async t => {
    const {transport} = setup(picoW);
    t.equal(await codeOf(transport.exec('1')), 'notConnected');
});

test('exec: timeout rejects, sends Ctrl-C, and re-enters the raw REPL before the next command', async t => {
    const {port, transport} = setup(clone(require('../fixtures/arc-sensors/timeout-recovery.json')));
    await transport.connect();
    t.equal(await codeOf(transport.exec('hang()', {timeoutMs: 30})), 'timeout');
    const result = await transport.exec('ok()');
    t.equal(result.stdout, '42\r\n');
    const log = port.hostLog;
    const ctrlC = log.indexOf('\x03');
    t.ok(ctrlC > 0);
    t.equal(log[ctrlC + 1], '\x01', 'Ctrl-A follows the Ctrl-C');
    await transport.disconnect();
});

test('interrupt: rejects in-flight and queued commands, then recovers', async t => {
    const {port, transport} = setup(clone(require('../fixtures/arc-sensors/timeout-recovery.json')));
    await transport.connect();
    const inFlight = codeOf(transport.exec('hang()', {timeoutMs: 1000}));
    const queued = codeOf(transport.exec('ok()'));
    await sleep(20);
    await transport.interrupt();
    t.equal(await inFlight, 'interrupted');
    t.equal(await queued, 'interrupted');
    t.ok(port.hostLog.includes('\x03'));
    t.equal(transport.connected, true);
    const result = await transport.exec('ok()');
    t.equal(result.stdout, '42\r\n');
    await transport.disconnect();
});

test('lost port: pending commands reject with disconnected, event reason lost', async t => {
    const {port, serial, transport} = setup(clone(require('../fixtures/arc-sensors/timeout-recovery.json')));
    const events = [];
    transport.on('disconnected', e => events.push(e));
    await transport.connect();
    const pending = codeOf(transport.exec('hang()', {timeoutMs: 1000}));
    const queued = codeOf(transport.exec('ok()'));
    await sleep(20);
    serial.unplug(port);
    t.equal(await pending, 'disconnected');
    t.equal(await queued, 'disconnected');
    await sleep(10);
    t.same(events, [{reason: 'lost'}]);
    t.equal(transport.connected, false);
    t.equal(await codeOf(transport.exec('ok()')), 'notConnected');
});

test('lost port: only the port disconnect event (stream still open)', async t => {
    const {port, transport} = setup(picoW);
    const events = [];
    transport.on('disconnected', e => events.push(e));
    await transport.connect();
    port.dispatch('disconnect');
    await sleep(10);
    t.same(events, [{reason: 'lost'}]);
    t.equal(transport.connected, false);
});

test('disconnect: sends Ctrl-B, releases the locks, closes the port, emits user', async t => {
    const {port, transport} = setup(picoW);
    const events = [];
    transport.on('disconnected', e => events.push(e));
    await transport.connect();
    await transport.disconnect();
    t.equal(port.hostLog[port.hostLog.length - 1], '\x02');
    t.equal(port.isOpen, false, 'close() succeeds only when the streams are unlocked');
    t.same(events, [{reason: 'user'}]);
    t.equal(transport.connected, false);
    t.equal(transport.port, null);
    t.equal(await codeOf(transport.exec('1')), 'notConnected');
    await transport.disconnect();
    t.equal(events.length, 1, 'a second disconnect does nothing');
});

test('disconnect: rejects commands still queued', async t => {
    const {transport} = setup(clone(require('../fixtures/arc-sensors/timeout-recovery.json')));
    await transport.connect();
    const pending = codeOf(transport.exec('hang()', {timeoutMs: 1000}));
    await sleep(20);
    await transport.disconnect();
    t.ok(['interrupted', 'disconnected'].includes(await pending));
});

test('reconnect after disconnect works on the same transport', async t => {
    const {port, transport} = setup(picoW);
    await transport.connect({port});
    await transport.disconnect();
    const second = new FakePort({transcript: picoW});
    await transport.connect({port: second});
    t.equal(transport.connected, true);
    t.equal(transport.port, second);
    await transport.disconnect();
});
