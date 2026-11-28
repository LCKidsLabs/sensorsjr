const {test} = require('tap');
const ArcBoard = require('../../src/extensions/arc_sensors/board');
const Blocks = require('../../src/extensions/arc_sensors');
const RawReplTransport = require('../../src/extensions/arc_sensors/transport');
const {FakeSerial, FakePort} = require('../fixtures/arc-sensors/fake-serial');

const transcript = name => require(`../fixtures/arc-sensors/${name}.json`);

const makeBoard = (name, portOptions) => {
    const port = new FakePort(Object.assign({transcript: transcript(name)}, portOptions));
    const serial = new FakeSerial({ports: [port], requestPortResult: port});
    const board = new ArcBoard({
        serial,
        transportFactory: opts => new RawReplTransport(Object.assign({
            enterTimeoutMs: 400, settleMs: 5, chunkDelayMs: 0
        }, opts))
    });
    return {port, serial, board};
};

const BOARDS = [
    ['connect-pico', 'pico', 'Pico', 22.5],
    ['connect-picow', 'picow', 'Pico W', 23.1],
    ['connect-pico2', 'pico2', 'Pico 2', 24],
    ['connect-pico2w', 'pico2w', 'Pico 2 W', 24.8],
    ['connect-generic', 'generic', 'MicroPython board', 41.2]
];

BOARDS.forEach(([file, profileId, boardName, temperature]) => {
    test(`${file}: connects over the real transport and reads the temperature`, async t => {
        const {board} = makeBoard(file);
        const state = await board.connectSerial();
        t.equal(state.status, 'connected');
        t.equal(state.kind, 'serial');
        t.equal(state.profileId, profileId);
        t.equal(state.boardName, boardName);
        t.equal(state.error, null);
        t.equal(await board.run({op: 'temperature'}), temperature);
        await board.disconnect();
        t.equal(board.getState().status, 'disconnected');
        t.end();
    });
});

test('no-micropython: noMicroPython', async t => {
    const {board} = makeBoard('no-micropython');
    const state = await board.connectSerial();
    t.equal(state.status, 'disconnected');
    t.equal(state.error.code, 'noMicroPython');
    t.end();
});

test('a port that is busy: portBusy', async t => {
    const {board, port} = makeBoard('connect-pico');
    port.failOpenWith('NetworkError');
    const state = await board.connectSerial();
    t.equal(state.status, 'disconnected');
    t.equal(state.error.code, 'portBusy');
    t.end();
});

test('exec-error: a Python error surfaces as pythonError', async t => {
    const {board} = makeBoard('exec-error-board');
    const state = await board.connectSerial();
    t.equal(state.status, 'connected');
    const error = await board.run({op: 'temperature'}).then(() => null, e => e);
    t.ok(error, 'the reading rejected');
    t.equal(error.code, 'pythonError');
    t.match(error.detail, /NameError/);
    t.equal(board.getState().status, 'connected', 'one bad command does not drop the board');
    await board.disconnect();
    t.end();
});

test('the temperature block reads through the real stack', async t => {
    const {board} = makeBoard('connect-picow');
    const runtime = {
        arcSensors: board,
        currentStepTime: 33,
        on: () => {},
        requestToolboxExtensionsUpdate: () => {}
    };
    const ext = new Blocks(runtime);
    await board.connectSerial();
    t.equal(await ext.temperature({UNIT: 'C'}), 23.1);
    await board.disconnect();
    t.end();
});
