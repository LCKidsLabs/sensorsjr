const range = (from, to) => {
    const out = [];
    for (let i = from; i <= to; i++) out.push(i);
    return out;
};

const gpLabel = n => `GP${n}`;
const plainLabel = n => String(n);

const picoDigital = range(0, 22).concat([26, 27, 28]);

const PROFILES = {
    pico2w: {
        id: 'pico2w',
        name: 'Pico 2 W',
        led: 'LED',
        analogPins: [26, 27, 28],
        digitalPins: picoDigital,
        hasTemperature: true,
        pinLabel: gpLabel
    },
    pico2: {
        id: 'pico2',
        name: 'Pico 2',
        led: 25,
        analogPins: [26, 27, 28],
        digitalPins: picoDigital,
        hasTemperature: true,
        pinLabel: gpLabel
    },
    picow: {
        id: 'picow',
        name: 'Pico W',
        led: 'LED',
        analogPins: [26, 27, 28],
        digitalPins: picoDigital,
        hasTemperature: true,
        pinLabel: gpLabel
    },
    pico: {
        id: 'pico',
        name: 'Pico',
        led: 25,
        analogPins: [26, 27, 28],
        digitalPins: range(0, 22).concat(range(25, 28)),
        hasTemperature: true,
        pinLabel: gpLabel
    },
    generic: {
        id: 'generic',
        name: 'MicroPython board',
        led: 'LED',
        analogPins: range(0, 39),
        digitalPins: range(0, 39),
        hasTemperature: true,
        pinLabel: plainLabel
    },
    sim: {
        id: 'sim',
        name: 'simulated',
        led: 'LED',
        analogPins: [26, 27, 28],
        digitalPins: picoDigital,
        hasTemperature: true,
        pinLabel: gpLabel
    }
};

const DETECTORS = [
    [/Pico\s*2\s*W\b/i, 'pico2w'],
    [/Pico\s*2/i, 'pico2'],
    [/Pico\s*W\b/i, 'picow'],
    [/Pico/i, 'pico']
];

/**
 * @param {string} machine - os.uname().machine
 * @returns {string} profile id
 */
const detectProfile = machine => {
    const text = String(machine || '');
    for (const [re, id] of DETECTORS) {
        if (re.test(text)) return id;
    }
    return 'generic';
};

const getProfile = id => PROFILES[id] || PROFILES.generic;

module.exports = {PROFILES, detectProfile, getProfile};
