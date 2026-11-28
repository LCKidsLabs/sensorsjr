const {test} = require('tap');
const Runtime = require('../../src/engine/runtime');
const VirtualMachine = require('../../src/virtual-machine');
const Blocks = require('../../src/extensions/arc_sensors');
const ArcBoard = require('../../src/extensions/arc_sensors/board');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const OPCODES = ['connect', 'whenConnected', 'temperature', 'analogRead', 'digitalRead', 'buttonPressed',
    'whenPin', 'setPin', 'setLed', 'setPwm', 'distance', 'dht'];

const make = async () => {
    const runtime = new Runtime();
    const board = new ArcBoard({serial: null, pollIntervalMs: 10, watchWindowMs: 60});
    runtime.arcSensors = board;
    const ext = new Blocks(runtime);
    await board.useSimulated();
    return {runtime, board, ext, sim: board.sim};
};

test('getInfo shape', async t => {
    const {runtime, board, ext} = await make();
    t.equal(runtime.arcSensors, board);
    t.equal(ext.board, board);
    const info = ext.getInfo();
    t.equal(info.id, 'arcSensors');
    t.equal(info.name, 'Sensors');
    t.equal(info.color1, '#1F7A8C');
    t.equal(info.color2, '#1A6878');
    t.equal(info.color3, '#155664');
    t.match(info.blockIconURI, /^data:image\/svg\+xml/);
    t.same(info.blocks.map(b => b.opcode), OPCODES);
    t.equal(info.blocks.find(b => b.opcode === 'whenPin').isEdgeActivated, true);
    t.equal(info.blocks.find(b => b.opcode === 'whenConnected').isEdgeActivated, true);

    // every referenced menu exists, and every default is in its menu
    t.same(Object.keys(info.menus).sort(),
        ['analogPin', 'analogScale', 'dhtType', 'dhtValue', 'digitalPin', 'level', 'onOff', 'tempUnit']);
    info.blocks.forEach(block => {
        Object.keys(block.arguments || {}).forEach(name => {
            const arg = block.arguments[name];
            if (!arg.menu) return;
            const menu = info.menus[arg.menu];
            t.ok(menu, `${block.opcode}.${name} menu ${arg.menu}`);
            const items = typeof menu.items === 'string' ? ext[menu.items]() : menu.items;
            t.ok(items.some(i => i.value === arg.defaultValue), `${block.opcode}.${name} default in menu`);
        });
    });
    t.equal(info.menus.analogPin.acceptReporters, true);
    t.equal(info.menus.digitalPin.acceptReporters, true);
    t.equal(info.menus.tempUnit.acceptReporters, false);
    t.same(ext._digitalPinMenu()[0], {text: 'GP0', value: '0'});
    t.same(ext._analogPinMenu().map(i => i.value), ['26', '27', '28']);
    t.end();
});

test('pin menus follow the profile', async t => {
    const {board, ext} = await make();
    board._setState({profileId: 'generic'});
    t.equal(ext._digitalPinMenu().length, 40);
    t.same(ext._digitalPinMenu()[3], {text: '3', value: '3'});
    t.end();
});

test('toolbox update only when the profile id changes', async t => {
    const {runtime, board} = await make();
    let updates = 0;
    runtime.requestToolboxExtensionsUpdate = () => updates++;
    board._setState({error: null});
    t.equal(updates, 0);
    board._setState({profileId: 'picow'});
    t.equal(updates, 1);
    board._setState({boardName: 'x'});
    t.equal(updates, 1);
    t.end();
});

test('readings against the simulated board', async t => {
    const {ext, sim} = await make();
    t.equal(await ext.temperature({UNIT: 'C'}), 22);
    t.equal(await ext.temperature({UNIT: 'F'}), 71.6);
    sim.set({temperatureC: -5.5});
    await wait(40);
    t.equal(await ext.temperature({UNIT: 'F'}), 22.1);

    sim.set({analog: {26: 50}});
    t.equal(await ext.analogRead({PIN: '26', SCALE: 'percent'}), 50);
    t.equal(await ext.analogRead({PIN: 26, SCALE: 'raw'}), Math.round(50 * 655.35));
    t.equal(await ext.analogRead({PIN: '28', SCALE: 'percent'}), 75);

    t.equal(await ext.digitalRead({PIN: '14'}), false);
    sim.set({switches: {14: true}});
    await wait(40);
    t.equal(await ext.digitalRead({PIN: '14'}), true);
    t.equal(await ext.digitalRead({PIN: '5'}), false, 'floating pin reads low with no pull');

    t.equal(await ext.buttonPressed({PIN: '15'}), false);
    sim.set({buttonPressed: true});
    await wait(40);
    t.equal(await ext.buttonPressed({PIN: '15'}), true);
    t.equal(await ext.buttonPressed({PIN: '5'}), false, 'pull-up: unconnected pin is not pressed');

    t.equal(await ext.distance({TRIG: '3', ECHO: '2'}), 50);
    sim.set({distanceCm: 120.5});
    await wait(40);
    t.equal(await ext.distance({TRIG: '3', ECHO: '2'}), 120.5);

    t.equal(await ext.dht({VALUE: 'temperature', TYPE: 'DHT11', PIN: '22'}), -5.5);
    t.equal(await ext.dht({VALUE: 'humidity', TYPE: 'DHT22', PIN: '22'}), 45);
    t.end();
});

test('outputs are recorded in the sim state', async t => {
    const {ext, sim} = await make();
    await ext.setPin({PIN: '16', STATE: 'on'});
    t.same(sim.getState().outputs[16], {mode: 'digital', value: 1});
    await ext.setPin({PIN: '16', STATE: 'off'});
    t.same(sim.getState().outputs[16], {mode: 'digital', value: 0});
    await ext.setPwm({PIN: '17', PERCENT: 40});
    t.same(sim.getState().outputs[17], {mode: 'pwm', value: 40});
    await ext.setPwm({PIN: '17', PERCENT: 250});
    t.same(sim.getState().outputs[17], {mode: 'pwm', value: 100});
    await ext.setPwm({PIN: '17', PERCENT: -3});
    t.same(sim.getState().outputs[17], {mode: 'pwm', value: 0});
    t.equal(sim.getState().led, false);
    await ext.setLed({STATE: 'on'});
    t.equal(sim.getState().led, true);
    await ext.setLed({STATE: 'off'});
    t.equal(sim.getState().led, false);
    t.end();
});

test('traffic light pins: distance on trig 16 / echo 17, LEDs on GP12-14', async t => {
    const {ext, sim} = await make();
    sim.set({distanceCm: 3});
    t.equal(await ext.distance({TRIG: '16', ECHO: '17'}), 3);
    await ext.setPin({PIN: '14', STATE: 'on'});
    await ext.setPin({PIN: '13', STATE: 'off'});
    await ext.setPin({PIN: '12', STATE: 'off'});
    const s = sim.getState();
    t.same(s.outputs, {
        12: {mode: 'digital', value: 0},
        13: {mode: 'digital', value: 0},
        14: {mode: 'digital', value: 1}
    });
    t.same(s.switches, {14: false, 16: false}, 'writing GP14 leaves the simulated Switch GP14 alone');
    t.equal(await ext.digitalRead({PIN: '14'}), false, 'reading GP14 still reads the switch');
    t.end();
});

test('whenConnected and connect', async t => {
    const runtime = new Runtime();
    const board = new ArcBoard({serial: null});
    runtime.arcSensors = board;
    const ext = new Blocks(runtime);
    t.equal(ext.whenConnected(), false);
    await ext.connect(); // no Web Serial: the error lands in state, nothing throws
    t.equal(board.getState().error.code, 'noWebSerial');
    await board.useSimulated();
    t.equal(ext.whenConnected(), true);
    t.notOk(ext.connect(), 'no-op when already connected');
    t.end();
});

test('whenPin edge via watchPin / pinLevel', async t => {
    const {board, ext, sim} = await make();
    t.equal(ext.whenPin({PIN: '15', LEVEL: 'low'}), false, 'no level known yet');
    t.ok(board.isPolling());
    await wait(40);
    t.equal(ext.whenPin({PIN: '15', LEVEL: 'low'}), false);
    t.equal(ext.whenPin({PIN: '15', LEVEL: 'high'}), true);
    sim.set({buttonPressed: true});
    await wait(40);
    t.equal(ext.whenPin({PIN: '15', LEVEL: 'low'}), true);
    t.equal(ext.whenPin({PIN: '15', LEVEL: 'high'}), false);
    await wait(120);
    t.notOk(board.isPolling());
    t.end();
});

test('not connected: defaults and no-ops', async t => {
    const runtime = new Runtime();
    const board = new ArcBoard({serial: null});
    runtime.arcSensors = board;
    const ext = new Blocks(runtime);
    t.equal(await ext.temperature({UNIT: 'C'}), 0);
    t.equal(await ext.temperature({UNIT: 'F'}), 0);
    t.equal(await ext.analogRead({PIN: '26', SCALE: 'percent'}), 0);
    t.equal(await ext.digitalRead({PIN: '14'}), false);
    t.equal(await ext.buttonPressed({PIN: '15'}), false);
    t.equal(await ext.distance({TRIG: '3', ECHO: '2'}), 0);
    t.equal(await ext.dht({VALUE: 'humidity', TYPE: 'DHT11', PIN: '22'}), 0);
    t.equal(ext.whenPin({PIN: '15', LEVEL: 'low'}), false);
    await ext.setPin({PIN: '16', STATE: 'on'});
    await ext.setLed({STATE: 'on'});
    await ext.setPwm({PIN: '16', PERCENT: 50});
    t.same(board.sim.getState().outputs, {});
    t.equal(board.sim.getState().led, false);
    t.end();
});

test('a failing reading reports the default', async t => {
    const {board, ext} = await make();
    board.run = () => Promise.reject(new Error('boom'));
    t.equal(await ext.temperature({UNIT: 'C'}), 0);
    t.equal(await ext.digitalRead({PIN: '14'}), false);
    t.end();
});

test('frame cache shares one run', async t => {
    const {board, ext} = await make();
    let runs = 0;
    const real = board.run.bind(board);
    board.run = command => {
        runs++;
        return real(command);
    };
    const [a, b] = await Promise.all([ext.temperature({UNIT: 'C'}), ext.temperature({UNIT: 'F'})]);
    t.equal(a, 22);
    t.equal(b, 71.6);
    t.equal(runs, 1, 'two parallel reads, one round trip');
    await ext.analogRead({PIN: '26', SCALE: 'raw'});
    await ext.analogRead({PIN: '27', SCALE: 'raw'});
    t.equal(runs, 3, 'different args are separate reads');
    await wait(60);
    await ext.temperature({UNIT: 'C'});
    t.equal(runs, 4, 'cache expires after a frame');
    t.end();
});

test('DHT readings are cached for 2 s', async t => {
    const {board, ext, sim} = await make();
    let runs = 0;
    const real = board.run.bind(board);
    board.run = command => {
        if (command.op === 'dht') runs++;
        return real(command);
    };
    await ext.dht({VALUE: 'temperature', TYPE: 'DHT11', PIN: '22'});
    sim.set({temperatureC: 30});
    await wait(60);
    t.equal(await ext.dht({VALUE: 'temperature', TYPE: 'DHT11', PIN: '22'}), 22, 'still the cached value');
    await ext.dht({VALUE: 'humidity', TYPE: 'DHT11', PIN: '22'});
    t.equal(runs, 1);
    await ext.dht({VALUE: 'humidity', TYPE: 'DHT22', PIN: '22'});
    t.equal(runs, 2, 'per type');
    await ext.dht({VALUE: 'humidity', TYPE: 'DHT11', PIN: '21'});
    t.equal(runs, 3, 'per pin');
    t.end();
});

test('PROJECT_STOP_ALL calls stopAll', async t => {
    const {runtime, board} = await make();
    let stops = 0;
    board.stopAll = () => stops++;
    runtime.emit('PROJECT_STOP_ALL');
    t.equal(stops, 1);
    t.end();
});

test('the extension creates and shares one board per runtime', t => {
    const runtime = new Runtime();
    const ext = new Blocks(runtime);
    t.ok(runtime.arcSensors instanceof ArcBoard);
    t.equal(ext.board, runtime.arcSensors);
    t.equal(new Blocks(runtime).board, ext.board);
    t.end();
});

test('loads through the extension manager', async t => {
    const vm = new VirtualMachine();
    t.notOk(vm.extensionManager.isExtensionLoaded('arcSensors'));
    await vm.extensionManager.loadExtensionURL('arcSensors');
    t.ok(vm.extensionManager.isExtensionLoaded('arcSensors'));
    t.ok(vm.runtime.arcSensors);
    const categories = vm.runtime.getBlocksXML ? vm.runtime.getBlocksXML() : [];
    t.ok(Array.isArray(categories));
    t.ok(vm.runtime._blockInfo.some(c => c.id === 'arcSensors'));
    vm.runtime.arcSensors.stopAll();
    t.end();
});
