/**
 * MicroPython snippets for the Arrow Sensors Junior serial driver.
 *
 * PRELUDE is exec'd once after connect and defines helpers (prefix _arc). Every command snippet is
 * one short call to a helper and prints exactly one line: the result as JSON.
 */
const {ArcSensorsError} = require('./errors');

const PRELUDE = [
    '# arrow-sensors prelude v1',
    'import sys, json, time',
    'from machine import Pin, ADC, PWM, time_pulse_us',
    'try:',
    '    import dht as _arc_dht_mod',
    'except ImportError:',
    '    _arc_dht_mod = None',
    'try:',
    '    _arc_o',
    'except NameError:',
    '    _arc_o = {}',
    '    _arc_w = {}',
    '    _arc_l = None',
    'def _arc_out(v):',
    '    print(json.dumps(v))',
    'def _arc_free(p):',
    '    w = _arc_w.pop(p, None)',
    '    if w:',
    '        w.deinit()',
    '    _arc_o.pop(p, None)',
    'def _arc_rd(p, up):',
    '    o = _arc_o.get(p)',
    '    if o is not None:',
    '        return o.value()',
    '    w = _arc_w.pop(p, None)',
    '    if w:',
    '        w.deinit()',
    '    return Pin(p, Pin.IN, Pin.PULL_UP if up else None).value()',
    'def _arc_rp(ps, up):',
    '    r = {}',
    '    for p in ps:',
    '        r[str(p)] = 1 if _arc_rd(p, up) else 0',
    '    _arc_out(r)',
    'def _arc_dw(p, v):',
    '    w = _arc_w.pop(p, None)',
    '    if w:',
    '        w.deinit()',
    '    o = _arc_o.get(p)',
    '    if o is None:',
    '        o = _arc_o[p] = Pin(p, Pin.OUT)',
    '    o.value(v)',
    '    _arc_out(None)',
    'def _arc_led(v, names):',
    '    global _arc_l',
    '    if _arc_l is None:',
    '        for n in names:',
    '            try:',
    '                _arc_l = Pin(n, Pin.OUT)',
    '                break',
    '            except Exception:',
    '                pass',
    '    if _arc_l is not None:',
    '        _arc_l.value(v)',
    '    _arc_out(None)',
    'def _arc_pw(p, d):',
    '    w = _arc_w.get(p)',
    '    if w is None:',
    '        _arc_o.pop(p, None)',
    '        w = _arc_w[p] = PWM(Pin(p))',
    '        w.freq(1000)',
    '    w.duty_u16(d)',
    '    _arc_out(None)',
    'def _arc_ad(p):',
    '    _arc_out(ADC(Pin(p)).read_u16())',
    'def _arc_temp_rp():',
    '    v = ADC(4).read_u16() * 3.3 / 65535',
    '    _arc_out(round(27 - (v - 0.706) / 0.001721, 1))',
    'def _arc_temp_esp():',
    '    try:',
    '        import esp32',
    '        _arc_out(round(esp32.mcu_temperature(), 1))',
    '    except Exception:',
    '        _arc_out(None)',
    'def _arc_dist(t, e):',
    '    _arc_free(t)',
    '    _arc_free(e)',
    '    tp = Pin(t, Pin.OUT)',
    '    ep = Pin(e, Pin.IN)',
    '    tp.value(0)',
    '    time.sleep_us(5)',
    '    tp.value(1)',
    '    time.sleep_us(10)',
    '    tp.value(0)',
    '    d = time_pulse_us(ep, 1, 30000)',
    '    _arc_out(None if d < 0 else round(d / 58, 1))',
    'def _arc_dht(k, p):',
    '    if _arc_dht_mod is None:',
    '        _arc_out(None)',
    '        return',
    '    try:',
    '        s = (_arc_dht_mod.DHT22 if k == "DHT22" else _arc_dht_mod.DHT11)(Pin(p))',
    '        s.measure()',
    '        _arc_out({"temperature": s.temperature(), "humidity": s.humidity()})',
    '    except Exception:',
    '        _arc_out(None)',
    ''
].join('\n');

const PRELUDE_TIMEOUT_MS = 3000;

const TIMEOUTS = {
    identify: 3000,
    distance: 1000,
    dht: 3000
};

/**
 * @param {object} command - a command from the shared vocabulary.
 * @returns {number} the timeout (ms) to give exec for this command.
 */
const timeoutFor = command => TIMEOUTS[command && command.op] || 2000;

const pinNumber = value => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0 || n > 255) {
        throw new ArcSensorsError('pythonError', `Not a pin number: ${value}`);
    }
    return n;
};

const level = value => (Number(value) ? 1 : 0);

const pullUp = pull => (pull === 'up' ? 1 : 0);

const ledNames = profile => {
    const led = profile && profile.led;
    if (profile && profile.id === 'generic') return ['LED', 2];
    return [led === null || typeof led === 'undefined' ? 'LED' : led];
};

/**
 * @param {object} command - a command from the shared vocabulary.
 * @param {object} profile - the board profile ({id, led, hasTemperature, ...}).
 * @returns {string} one line of MicroPython that prints the result as one JSON line.
 */
const pythonFor = (command, profile) => {
    const prof = profile || {};
    switch (command && command.op) {
    case 'identify':
        return 'import os, sys, json; u = os.uname(); ' +
            'print(json.dumps({"machine": u.machine, "implementation": sys.implementation.name}))';
    case 'temperature':
        if (prof.id === 'generic') return '_arc_temp_esp()';
        if (prof.hasTemperature === false) return 'print("null")';
        return '_arc_temp_rp()';
    case 'analogRead':
        return `_arc_ad(${pinNumber(command.pin)})`;
    case 'digitalRead':
        return `_arc_out(_arc_rd(${pinNumber(command.pin)}, ${pullUp(command.pull)}))`;
    case 'readPins':
        return `_arc_rp([${(command.pins || []).map(pinNumber).join(', ')}], ${pullUp(command.pull || 'up')})`;
    case 'digitalWrite':
        return `_arc_dw(${pinNumber(command.pin)}, ${level(command.value)})`;
    case 'led': {
        const names = ledNames(prof).map(n => JSON.stringify(n));
        return `_arc_led(${level(command.value)}, [${names.join(', ')}])`;
    }
    case 'pwm': {
        const percent = Math.min(100, Math.max(0, Number(command.percent) || 0));
        return `_arc_pw(${pinNumber(command.pin)}, ${Math.round(percent * 655.35)})`;
    }
    case 'distance':
        return `_arc_dist(${pinNumber(command.trig)}, ${pinNumber(command.echo)})`;
    case 'dht':
        return `_arc_dht(${JSON.stringify(command.type === 'DHT22' ? 'DHT22' : 'DHT11')}, ` +
            `${pinNumber(command.pin)})`;
    default:
        throw new ArcSensorsError('pythonError', `Unknown command: ${command && command.op}`);
    }
};

const oneDecimal = value => Math.round(value * 10) / 10;

const numberOrNull = value => (typeof value === 'number' && isFinite(value) ? oneDecimal(value) : null);

/**
 * Turn the stdout of a command snippet into the vocabulary's result value.
 * @param {object} command - the command that was run.
 * @param {string} stdout - what the board printed.
 * @returns {*} the shaped result.
 */
const parseResult = (command, stdout) => {
    const op = command && command.op;
    if (op === 'digitalWrite' || op === 'led' || op === 'pwm') return null;
    const lines = String(stdout).split(/\r?\n/)
        .map(line => line.trim())
        .filter(line => line !== '');
    const last = lines.length ? lines[lines.length - 1] : '';
    let value;
    try {
        value = JSON.parse(last);
    } catch (e) {
        throw new ArcSensorsError('pythonError', 'Unexpected answer from the board', last);
    }
    switch (op) {
    case 'identify':
        if (!value || typeof value !== 'object') {
            throw new ArcSensorsError('pythonError', 'Unexpected answer from the board', last);
        }
        return {machine: String(value.machine), implementation: String(value.implementation)};
    case 'temperature':
    case 'distance':
        return numberOrNull(value);
    case 'analogRead':
        return Math.min(65535, Math.max(0, Math.round(Number(value) || 0)));
    case 'digitalRead':
        return Number(value) ? 1 : 0;
    case 'readPins': {
        const result = {};
        Object.keys(value || {}).forEach(key => {
            result[key] = Number(value[key]) ? 1 : 0;
        });
        return result;
    }
    case 'dht':
        if (!value || typeof value !== 'object') return null;
        return {temperature: Number(value.temperature), humidity: Number(value.humidity)};
    default:
        throw new ArcSensorsError('pythonError', `Unknown command: ${op}`);
    }
};

module.exports = {PRELUDE, PRELUDE_TIMEOUT_MS, pythonFor, parseResult, timeoutFor};
