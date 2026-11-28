const {test} = require('tap');
const {PRELUDE, pythonFor, parseResult, timeoutFor} = require('../../src/extensions/arc_sensors/python');
const {ArcSensorsError} = require('../../src/extensions/arc_sensors/errors');

const PICO = {id: 'pico', led: 25, hasTemperature: true};
const PICOW = {id: 'picow', led: 'LED', hasTemperature: true};
const GENERIC = {id: 'generic', led: 'LED', hasTemperature: true};
const NO_TEMP = {id: 'generic', led: 2, hasTemperature: false};

const codeOf = fn => {
    try {
        fn();
    } catch (e) {
        return e instanceof ArcSensorsError ? e.code : `other:${e.message}`;
    }
    return null;
};

test('PRELUDE shape', t => {
    t.type(PRELUDE, 'string');
    t.ok(PRELUDE.startsWith('# arrow-sensors prelude'));
    t.ok(PRELUDE.endsWith('\n'));
    t.notMatch(PRELUDE, /\t/);
    const lines = PRELUDE.split('\n');
    // Every top-level def uses the _arc prefix.
    lines.filter(l => /^def /.test(l)).forEach(l => t.match(l, /^def _arc_/, l));
    // Modules that may be missing are only imported inside try or a function (indented).
    lines.filter(l => /import\s+(dht|esp32)\b/.test(l)).forEach(l => t.match(l, /^\s+import /, l));
    t.notMatch(PRELUDE, /^import .*\b(dht|esp32)\b/m);
    t.match(PRELUDE, /except ImportError/);
    // Idempotent state: only created when missing.
    t.match(PRELUDE, /try:\n {4}_arc_o\nexcept NameError:\n {4}_arc_o = \{\}/);
    t.match(PRELUDE, /def _arc_out\(v\):\n {4}print\(json\.dumps\(v\)\)/);
    // The prelude prints nothing on its own.
    t.notMatch(PRELUDE, /^print/m);
    t.end();
});

test('PRELUDE defines every helper the snippets call', t => {
    const names = [
        'identify', 'temperature', 'analogRead', 'digitalRead', 'readPins', 'digitalWrite',
        'led', 'pwm', 'distance', 'dht'
    ];
    const commands = {
        identify: {op: 'identify'},
        temperature: {op: 'temperature'},
        analogRead: {op: 'analogRead', pin: 26},
        digitalRead: {op: 'digitalRead', pin: 14, pull: 'none'},
        readPins: {op: 'readPins', pins: [14, 15], pull: 'up'},
        digitalWrite: {op: 'digitalWrite', pin: 16, value: 1},
        led: {op: 'led', value: 1},
        pwm: {op: 'pwm', pin: 16, percent: 50},
        distance: {op: 'distance', trig: 3, echo: 2},
        dht: {op: 'dht', type: 'DHT11', pin: 22}
    };
    names.forEach(name => {
        [PICO, PICOW, GENERIC].forEach(profile => {
            const code = pythonFor(commands[name], profile);
            (code.match(/_arc_\w+(?=\()/g) || []).forEach(fn => {
                t.ok(PRELUDE.includes(`def ${fn}(`), `${name}/${profile.id}: ${fn}`);
            });
        });
    });
    t.end();
});

test('pythonFor: one line each, exact text', t => {
    const identify = pythonFor({op: 'identify'}, PICO);
    t.match(identify, /os\.uname\(\)/);
    t.match(identify, /sys\.implementation\.name/);

    t.equal(pythonFor({op: 'temperature'}, PICO), '_arc_temp_rp()');
    t.equal(pythonFor({op: 'temperature'}, PICOW), '_arc_temp_rp()');
    t.equal(pythonFor({op: 'temperature'}, GENERIC), '_arc_temp_esp()');
    t.equal(pythonFor({op: 'temperature'}, NO_TEMP), '_arc_temp_esp()');
    t.equal(pythonFor({op: 'temperature'}, {id: 'pico', hasTemperature: false}), 'print("null")');

    t.equal(pythonFor({op: 'analogRead', pin: 26}, PICO), '_arc_ad(26)');
    t.equal(pythonFor({op: 'digitalRead', pin: 14, pull: 'none'}, PICO), '_arc_out(_arc_rd(14, 0))');
    t.equal(pythonFor({op: 'digitalRead', pin: 15, pull: 'up'}, PICO), '_arc_out(_arc_rd(15, 1))');
    t.equal(pythonFor({op: 'readPins', pins: [14, 15, 16], pull: 'up'}, PICO), '_arc_rp([14, 15, 16], 1)');
    t.equal(pythonFor({op: 'readPins', pins: [], pull: 'up'}, PICO), '_arc_rp([], 1)');
    t.equal(pythonFor({op: 'digitalWrite', pin: 16, value: 1}, PICO), '_arc_dw(16, 1)');
    t.equal(pythonFor({op: 'digitalWrite', pin: 16, value: 0}, PICO), '_arc_dw(16, 0)');
    t.equal(pythonFor({op: 'distance', trig: 3, echo: 2}, PICO), '_arc_dist(3, 2)');
    t.equal(pythonFor({op: 'dht', type: 'DHT11', pin: 22}, PICO), '_arc_dht("DHT11", 22)');
    t.equal(pythonFor({op: 'dht', type: 'DHT22', pin: 4}, GENERIC), '_arc_dht("DHT22", 4)');

    [
        {op: 'identify'}, {op: 'temperature'}, {op: 'analogRead', pin: 27},
        {op: 'readPins', pins: [1, 2], pull: 'up'}, {op: 'led', value: 1},
        {op: 'pwm', pin: 16, percent: 50}, {op: 'distance', trig: 3, echo: 2}
    ].forEach(command => {
        t.notMatch(pythonFor(command, PICO), /\n/, `${command.op} is one line`);
    });
    t.end();
});

test('pythonFor: led uses the profile pin; generic tries LED then 2', t => {
    t.equal(pythonFor({op: 'led', value: 1}, PICO), '_arc_led(1, [25])');
    t.equal(pythonFor({op: 'led', value: 0}, PICO), '_arc_led(0, [25])');
    t.equal(pythonFor({op: 'led', value: 1}, PICOW), '_arc_led(1, ["LED"])');
    t.equal(pythonFor({op: 'led', value: 1}, GENERIC), '_arc_led(1, ["LED", 2])');
    t.equal(pythonFor({op: 'led', value: true}, PICO), '_arc_led(1, [25])');
    t.end();
});

test('pythonFor: pwm duty is round(percent * 655.35), percent clamped 0..100', t => {
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: 50}, PICO), '_arc_pw(16, 32768)');
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: 0}, PICO), '_arc_pw(16, 0)');
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: 100}, PICO), '_arc_pw(16, 65535)');
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: 250}, PICO), '_arc_pw(16, 65535)');
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: -5}, PICO), '_arc_pw(16, 0)');
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: 'abc'}, PICO), '_arc_pw(16, 0)');
    t.equal(pythonFor({op: 'pwm', pin: 16, percent: 33.3}, PICO), `_arc_pw(16, ${Math.round(33.3 * 655.35)})`);
    t.end();
});

test('pythonFor: PRELUDE sets 1000 Hz and the temperature formula, dht and distance details', t => {
    t.match(PRELUDE, /w\.freq\(1000\)/);
    t.match(PRELUDE, /27 - \(v - 0\.706\) \/ 0\.001721/);
    t.match(PRELUDE, /ADC\(4\)\.read_u16\(\) \* 3\.3 \/ 65535/);
    t.match(PRELUDE, /time_pulse_us\(ep, 1, 30000\)/);
    t.match(PRELUDE, /d \/ 58/);
    t.match(PRELUDE, /esp32\.mcu_temperature\(\)/);
    t.end();
});

test('pythonFor: rejects bad pins and unknown commands (no injection)', t => {
    t.equal(codeOf(() => pythonFor({op: 'analogRead', pin: '26); import os'}, PICO)), 'pythonError');
    t.equal(codeOf(() => pythonFor({op: 'digitalWrite', pin: -1, value: 1}, PICO)), 'pythonError');
    t.equal(codeOf(() => pythonFor({op: 'digitalWrite', pin: 1.5, value: 1}, PICO)), 'pythonError');
    t.equal(codeOf(() => pythonFor({op: 'readPins', pins: [1, 'x'], pull: 'up'}, PICO)), 'pythonError');
    t.equal(codeOf(() => pythonFor({op: 'distance', trig: 3}, PICO)), 'pythonError');
    t.equal(codeOf(() => pythonFor({op: 'nope'}, PICO)), 'pythonError');
    t.equal(codeOf(() => pythonFor(null, PICO)), 'pythonError');
    t.equal(pythonFor({op: 'analogRead', pin: '27'}, PICO), '_arc_ad(27)', 'numeric strings are fine');
    // type is whitelisted, never pasted in
    t.equal(pythonFor({op: 'dht', type: 'x"); evil("', pin: 2}, PICO), '_arc_dht("DHT11", 2)');
    t.end();
});

test('timeoutFor', t => {
    t.equal(timeoutFor({op: 'identify'}), 3000);
    t.equal(timeoutFor({op: 'distance'}), 1000);
    t.equal(timeoutFor({op: 'dht'}), 3000);
    t.equal(timeoutFor({op: 'temperature'}), 2000);
    t.equal(timeoutFor({op: 'readPins'}), 2000);
    t.end();
});

test('parseResult: identify', t => {
    const out = '{"machine": "Raspberry Pi Pico W with RP2040", "implementation": "micropython"}\r\n';
    t.same(parseResult({op: 'identify'}, out), {
        machine: 'Raspberry Pi Pico W with RP2040',
        implementation: 'micropython'
    });
    t.equal(codeOf(() => parseResult({op: 'identify'}, '3\r\n')), 'pythonError');
    t.end();
});

test('parseResult: temperature and distance (one decimal, null kept)', t => {
    t.equal(parseResult({op: 'temperature'}, '22.5\r\n'), 22.5);
    t.equal(parseResult({op: 'temperature'}, '22.46\r\n'), 22.5);
    t.equal(parseResult({op: 'temperature'}, '-3\r\n'), -3);
    t.equal(parseResult({op: 'temperature'}, 'null\r\n'), null);
    t.equal(parseResult({op: 'distance'}, '12.3\n'), 12.3);
    t.equal(parseResult({op: 'distance'}, 'null\n'), null);
    t.end();
});

test('parseResult: analogRead, digitalRead, readPins', t => {
    t.equal(parseResult({op: 'analogRead'}, '32768\r\n'), 32768);
    t.equal(parseResult({op: 'analogRead'}, '70000\r\n'), 65535);
    t.equal(parseResult({op: 'analogRead'}, '12.6\r\n'), 13);
    t.equal(parseResult({op: 'digitalRead'}, '1\r\n'), 1);
    t.equal(parseResult({op: 'digitalRead'}, '0\r\n'), 0);
    t.equal(parseResult({op: 'digitalRead'}, 'true\r\n'), 1);
    t.same(parseResult({op: 'readPins'}, '{"14": 1, "15": 0, "16": 1}\r\n'), {14: 1, 15: 0, 16: 1});
    t.same(parseResult({op: 'readPins'}, '{}\r\n'), {});
    t.end();
});

test('parseResult: dht', t => {
    t.same(parseResult({op: 'dht'}, '{"temperature": 24, "humidity": 51}\r\n'), {temperature: 24, humidity: 51});
    t.equal(parseResult({op: 'dht'}, 'null\r\n'), null);
    t.end();
});

test('parseResult: commands without a result give null', t => {
    t.equal(parseResult({op: 'digitalWrite'}, 'null\r\n'), null);
    t.equal(parseResult({op: 'led'}, ''), null);
    t.equal(parseResult({op: 'pwm'}, 'null'), null);
    t.end();
});

test('parseResult: uses the last non-empty line; rejects junk', t => {
    t.equal(parseResult({op: 'digitalRead'}, 'warming up\r\n1\r\n\r\n'), 1);
    t.equal(codeOf(() => parseResult({op: 'digitalRead'}, '')), 'pythonError');
    try {
        parseResult({op: 'analogRead'}, 'oops not json\r\n');
        t.fail('should throw');
    } catch (e) {
        t.equal(e.code, 'pythonError');
        t.equal(e.detail, 'oops not json');
    }
    t.equal(codeOf(() => parseResult({op: 'nope'}, '1')), 'pythonError');
    t.end();
});
