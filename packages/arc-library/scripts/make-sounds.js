/**
 * Arrow Sensors Junior sound synthesizer.
 *
 * Writes the 44 library sounds to packages/arc-library/media/sounds/<slug>.wav:
 * RIFF/WAVE PCM 16-bit mono 22050 Hz, peak about -3 dBFS, 5 ms fades.
 * Fully deterministic (seeded noise, no clock, no randomness), so a rerun gives
 * byte-identical files. `--verify` regenerates in memory and compares with the
 * files on disk, exiting 1 on any difference. Dependency-free (fs, path only).
 */

const fs = require('fs');
const path = require('path');

const RATE = 22050;
const PEAK = 0.708; // -3 dBFS
const FADE = 0.005;
const TAU = Math.PI * 2;
const OUT_DIR = path.join(__dirname, '..', 'media', 'sounds');

// mulberry32: small seeded PRNG returning [0, 1)
const prng = seed => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

const buf = seconds => new Float64Array(Math.round(seconds * RATE));

const wave = (shape, ph) => {
    const x = ph - Math.floor(ph);
    switch (shape) {
    case 'square': return x < 0.5 ? 1 : -1;
    case 'saw': return (2 * x) - 1;
    case 'tri': return x < 0.5 ? (4 * x) - 1 : 3 - (4 * x);
    default: return Math.sin(TAU * x);
    }
};

/**
 * Add one oscillator voice to buffer b.
 * Options: start, dur, f0, f1 (exponential sweep), shape, amp, att, rel, decay,
 * fm {ratio, depth}, am {rate, depth}, vib {rate, depth, decay}, fn (freq at u).
 */
const voice = (b, o) => {
    const n0 = Math.round((o.start || 0) * RATE);
    const n = Math.round(o.dur * RATE);
    const att = o.att === undefined ? 0.005 : o.att;
    const rel = o.rel === undefined ? 0.02 : o.rel;
    const amp = o.amp === undefined ? 1 : o.amp;
    let ph = 0;
    let phm = 0;
    for (let i = 0; i < n; i++) {
        const t = i / RATE;
        const u = i / n;
        let f = o.fn ? o.fn(u) : (o.f1 ? o.f0 * Math.pow(o.f1 / o.f0, u) : o.f0);
        if (o.vib) {
            f *= 1 + (o.vib.depth * Math.sin(TAU * o.vib.rate * t) *
                (o.vib.decay ? Math.exp(-o.vib.decay * t) : 1));
        }
        ph += f / RATE;
        let s;
        if (o.fm) {
            phm += (f * o.fm.ratio) / RATE;
            s = Math.sin((TAU * ph) + (o.fm.depth * Math.sin(TAU * phm)));
        } else {
            s = wave(o.shape, ph);
        }
        let e = Math.min(1, t / att) * Math.min(1, (o.dur - t) / rel);
        if (o.decay) e *= Math.exp(-o.decay * t);
        if (o.am) e *= 1 - o.am.depth + (o.am.depth * (0.5 + (0.5 * Math.sin(TAU * o.am.rate * t))));
        const k = n0 + i;
        if (k < b.length) b[k] += amp * e * s;
    }
};

/**
 * Add filtered noise to buffer b.
 * Options: start, dur, amp, lp / lp1 (one-pole coefficient, swept), hp, decay,
 * att, rel, bell (sine-shaped envelope), am {rate, depth}, rng.
 */
const noise = (b, o) => {
    const n0 = Math.round((o.start || 0) * RATE);
    const n = Math.round(o.dur * RATE);
    const att = o.att === undefined ? 0.005 : o.att;
    const rel = o.rel === undefined ? 0.02 : o.rel;
    const amp = o.amp === undefined ? 1 : o.amp;
    const lp1 = o.lp1 === undefined ? o.lp : o.lp1;
    let y = 0;
    let slow = 0;
    for (let i = 0; i < n; i++) {
        const t = i / RATE;
        const u = i / n;
        const a = o.lp + ((lp1 - o.lp) * u);
        const x = (o.rng() * 2) - 1;
        y += a * (x - y);
        let s = y;
        if (o.hp) {
            slow += 0.15 * (y - slow);
            s = y - slow;
        }
        let e = Math.min(1, t / att) * Math.min(1, (o.dur - t) / rel);
        if (o.decay) e *= Math.exp(-o.decay * t);
        if (o.bell) e *= Math.sin(Math.PI * u);
        if (o.am) e *= 1 - o.am.depth + (o.am.depth * (0.5 + (0.5 * Math.sin(TAU * o.am.rate * t))));
        const k = n0 + i;
        if (k < b.length) b[k] += amp * e * s;
    }
};

const midi = m => 440 * Math.pow(2, (m - 69) / 12);

// A clean, soft note: sine with gentle 2nd and 3rd harmonics and a plucked decay.
const note = (b, start, dur, f, amp, decay) => {
    voice(b, {start, dur, f0: f, amp: amp, att: 0.012, rel: 0.06, decay});
    voice(b, {start, dur, f0: f * 2, amp: amp * 0.25, att: 0.012, rel: 0.06, decay: decay * 1.6});
    voice(b, {start, dur, f0: f * 3, amp: amp * 0.08, att: 0.012, rel: 0.06, decay: decay * 2.2});
};

// A bell: sine plus inharmonic partials, each ringing for a different time.
const bell = (b, start, dur, f, amp) => {
    voice(b, {start, dur, f0: f, amp: amp, att: 0.002, rel: 0.1, decay: 3.5});
    voice(b, {start, dur, f0: f * 2.76, amp: amp * 0.4, att: 0.002, rel: 0.1, decay: 6});
    voice(b, {start, dur, f0: f * 5.4, amp: amp * 0.18, att: 0.002, rel: 0.1, decay: 10});
};

const makeNote = midiNote => () => {
    const b = buf(0.8);
    note(b, 0, 0.8, midi(midiNote), 1, 3.2);
    return b;
};

const SOUNDS = [
    // effects
    ['beep', () => {
        const b = buf(0.3);
        voice(b, {start: 0, dur: 0.15, f0: 660, amp: 1, rel: 0.03});
        voice(b, {start: 0, dur: 0.15, f0: 1320, amp: 0.15, rel: 0.03});
        voice(b, {start: 0.15, dur: 0.15, f0: 880, amp: 1, rel: 0.05});
        voice(b, {start: 0.15, dur: 0.15, f0: 1760, amp: 0.15, rel: 0.05});
        return b;
    }],
    ['boop', () => {
        const b = buf(0.28);
        voice(b, {dur: 0.28, f0: 320, f1: 150, amp: 1, att: 0.01, rel: 0.1, decay: 4});
        voice(b, {dur: 0.28, f0: 640, f1: 300, amp: 0.2, att: 0.01, rel: 0.1, decay: 6});
        return b;
    }],
    ['blip', () => {
        const b = buf(0.12);
        voice(b, {dur: 0.12, f0: 900, f1: 1500, shape: 'tri', amp: 1, rel: 0.03});
        return b;
    }],
    ['chirp', () => {
        const b = buf(0.4);
        voice(b, {start: 0, dur: 0.12, f0: 1700, f1: 3200, amp: 1, rel: 0.04});
        voice(b, {start: 0.17, dur: 0.12, f0: 1900, f1: 3500, amp: 0.9, rel: 0.04});
        voice(b, {start: 0.17, dur: 0.12, f0: 3800, f1: 7000, amp: 0.12, rel: 0.04});
        return b;
    }],
    ['click', () => {
        const b = buf(0.1);
        noise(b, {dur: 0.1, lp: 1, hp: true, decay: 90, amp: 1, rng: prng(11), att: 0.001, rel: 0.01});
        voice(b, {dur: 0.1, f0: 1800, amp: 0.3, decay: 80, att: 0.001, rel: 0.01});
        return b;
    }],
    ['pop', () => {
        const b = buf(0.15);
        voice(b, {dur: 0.15, f0: 700, f1: 120, amp: 1, att: 0.002, rel: 0.05, decay: 18});
        noise(b, {dur: 0.15, lp: 0.5, decay: 60, amp: 0.25, rng: prng(12), att: 0.001, rel: 0.02});
        return b;
    }],
    ['ping', () => {
        const b = buf(0.9);
        voice(b, {dur: 0.9, f0: 1320, amp: 1, att: 0.002, rel: 0.2, decay: 5});
        voice(b, {dur: 0.9, f0: 1320 * 2.01, amp: 0.2, att: 0.002, rel: 0.2, decay: 9});
        return b;
    }],
    ['ding', () => {
        const b = buf(1.4);
        bell(b, 0, 1.4, 880, 1);
        return b;
    }],
    ['buzz', () => {
        const b = buf(0.5);
        voice(b, {dur: 0.5, f0: 140, shape: 'saw', amp: 0.7, att: 0.01, rel: 0.05, am: {rate: 50, depth: 0.6}});
        voice(b, {dur: 0.5, f0: 141.5, shape: 'square', amp: 0.35, att: 0.01, rel: 0.05});
        return b;
    }],
    ['zap', () => {
        const b = buf(0.35);
        voice(b, {dur: 0.35, f0: 2400, f1: 90, shape: 'saw', amp: 0.7, att: 0.002, rel: 0.08});
        voice(b, {dur: 0.35, f0: 1200, f1: 60, fm: {ratio: 3.1, depth: 4}, amp: 0.5, att: 0.002, rel: 0.08});
        noise(b, {dur: 0.35, lp: 1, hp: true, decay: 8, amp: 0.4, rng: prng(13), rel: 0.05});
        return b;
    }],
    ['laser', () => {
        const b = buf(0.35);
        voice(b, {dur: 0.35, f0: 3000, f1: 250, amp: 0.9, att: 0.002, rel: 0.1, decay: 2});
        voice(b, {dur: 0.35, f0: 1500, f1: 125, shape: 'square', amp: 0.25, att: 0.002, rel: 0.1, decay: 3});
        return b;
    }],
    ['power-up', () => {
        const b = buf(0.6);
        [72, 76, 79, 84, 88].forEach((m, i) => {
            voice(b, {start: i * 0.07, dur: 0.1, f0: midi(m), shape: 'square', amp: 0.45, rel: 0.03});
        });
        voice(b, {start: 0.35, dur: 0.25, f0: midi(91), shape: 'square', amp: 0.5, rel: 0.2, decay: 4});
        return b;
    }],
    ['power-down', () => {
        const b = buf(0.7);
        [88, 84, 79, 76, 72].forEach((m, i) => {
            voice(b, {start: i * 0.08, dur: 0.11, f0: midi(m), shape: 'square', amp: 0.45, rel: 0.03});
        });
        voice(b, {start: 0.4, dur: 0.3, f0: midi(72), f1: midi(55), shape: 'square', amp: 0.45, rel: 0.2});
        return b;
    }],
    ['coin', () => {
        const b = buf(0.5);
        voice(b, {start: 0, dur: 0.07, f0: 988, shape: 'square', amp: 0.5, rel: 0.02});
        voice(b, {start: 0.07, dur: 0.43, f0: 1319, shape: 'square', amp: 0.5, rel: 0.2, decay: 6});
        return b;
    }],
    ['jump', () => {
        const b = buf(0.28);
        voice(b, {dur: 0.28, f0: 220, f1: 700, shape: 'square', amp: 0.55, rel: 0.08});
        voice(b, {dur: 0.28, f0: 110, f1: 350, amp: 0.5, rel: 0.08});
        return b;
    }],
    ['bounce', () => {
        const b = buf(0.7);
        voice(b, {dur: 0.7, f0: 420, f1: 180, shape: 'tri', amp: 1, att: 0.01, rel: 0.2, decay: 3,
            vib: {rate: 22, depth: 0.35, decay: 4}});
        return b;
    }],
    ['whoosh', () => {
        const b = buf(0.9);
        noise(b, {dur: 0.9, lp: 0.03, lp1: 0.5, bell: true, amp: 1.2, rng: prng(14), att: 0.02, rel: 0.1});
        noise(b, {dur: 0.9, lp: 0.5, lp1: 0.05, bell: true, amp: 0.3, rng: prng(15), att: 0.02, rel: 0.1});
        return b;
    }],
    ['alarm', () => {
        const b = buf(1.2);
        for (let i = 0; i < 6; i++) {
            voice(b, {start: i * 0.2, dur: 0.18, f0: i % 2 ? 660 : 990, shape: 'square', amp: 0.5, rel: 0.02});
        }
        return b;
    }],
    ['siren', () => {
        const b = buf(1.6);
        voice(b, {dur: 1.6, fn: u => 800 + (350 * Math.sin(TAU * 2 * u - (Math.PI / 2))), amp: 0.8, att: 0.03,
            rel: 0.06});
        voice(b, {dur: 1.6, fn: u => 1600 + (700 * Math.sin(TAU * 2 * u - (Math.PI / 2))), amp: 0.12, att: 0.03,
            rel: 0.06});
        return b;
    }],
    ['error', () => {
        const b = buf(0.45);
        voice(b, {start: 0, dur: 0.2, f0: 220, shape: 'saw', amp: 0.6, rel: 0.03});
        voice(b, {start: 0.22, dur: 0.23, f0: 165, shape: 'saw', amp: 0.6, rel: 0.06});
        return b;
    }],
    ['success', () => {
        const b = buf(0.8);
        [72, 76, 79].forEach((m, i) => note(b, i * 0.1, 0.3, midi(m), 0.6, 3));
        note(b, 0.3, 0.5, midi(84), 0.8, 3);
        return b;
    }],
    ['fail', () => {
        const b = buf(1.0);
        [64, 63, 62].forEach((m, i) => {
            voice(b, {start: i * 0.2, dur: 0.2, f0: midi(m), shape: 'tri', amp: 0.8, att: 0.01, rel: 0.04});
        });
        voice(b, {start: 0.6, dur: 0.4, f0: midi(61), f1: midi(58), shape: 'tri', amp: 0.8, att: 0.01, rel: 0.15,
            vib: {rate: 6, depth: 0.03}});
        return b;
    }],
    ['button-press', () => {
        const b = buf(0.14);
        noise(b, {dur: 0.04, lp: 0.9, hp: true, decay: 60, amp: 0.8, rng: prng(16), att: 0.001, rel: 0.01});
        voice(b, {dur: 0.14, f0: 280, f1: 190, amp: 0.8, att: 0.002, rel: 0.05, decay: 20});
        return b;
    }],
    ['switch-toggle', () => {
        const b = buf(0.22);
        const r = prng(17);
        noise(b, {start: 0, dur: 0.05, lp: 0.9, hp: true, decay: 70, amp: 0.9, rng: r, att: 0.001, rel: 0.01});
        noise(b, {start: 0.09, dur: 0.05, lp: 0.9, hp: true, decay: 70, amp: 0.7, rng: r, att: 0.001, rel: 0.01});
        voice(b, {start: 0, dur: 0.05, f0: 1500, amp: 0.3, decay: 70, att: 0.001, rel: 0.01});
        voice(b, {start: 0.09, dur: 0.1, f0: 1100, amp: 0.3, decay: 60, att: 0.001, rel: 0.01});
        return b;
    }],
    ['servo-whir', () => {
        const b = buf(0.9);
        const sweep = u => 150 + (110 * Math.sin(Math.PI * u));
        voice(b, {dur: 0.9, fn: sweep, shape: 'saw', amp: 0.4, att: 0.05, rel: 0.1, am: {rate: 38, depth: 0.5}});
        voice(b, {dur: 0.9, fn: u => sweep(u) * 6, shape: 'square', amp: 0.08, att: 0.05, rel: 0.1});
        noise(b, {dur: 0.9, lp: 0.25, bell: true, amp: 0.25, rng: prng(18), att: 0.05, rel: 0.1});
        return b;
    }],
    ['motor-hum', () => {
        const b = buf(1.6);
        voice(b, {dur: 1.6, f0: 72, shape: 'saw', amp: 0.5, att: 0.15, rel: 0.2, vib: {rate: 3, depth: 0.01}});
        voice(b, {dur: 1.6, f0: 144, amp: 0.4, att: 0.15, rel: 0.2});
        voice(b, {dur: 1.6, f0: 288, amp: 0.15, att: 0.15, rel: 0.2, am: {rate: 12, depth: 0.5}});
        noise(b, {dur: 1.6, lp: 0.08, amp: 0.25, rng: prng(19), att: 0.15, rel: 0.2});
        return b;
    }],
    ['noise-burst', () => {
        const b = buf(0.35);
        noise(b, {dur: 0.35, lp: 1, amp: 0.8, decay: 7, rng: prng(20), att: 0.003, rel: 0.1});
        return b;
    }],
    ['phone-ring', () => {
        const b = buf(1.7);
        [0, 0.5].forEach(s => {
            voice(b, {start: s, dur: 0.38, f0: 440, amp: 0.5, att: 0.01, rel: 0.02, am: {rate: 20, depth: 0.7}});
            voice(b, {start: s, dur: 0.38, f0: 480, amp: 0.5, att: 0.01, rel: 0.02, am: {rate: 20, depth: 0.7}});
        });
        return b;
    }],

    // space
    ['rocket-launch', () => {
        const b = buf(1.95);
        noise(b, {dur: 1.95, lp: 0.03, lp1: 0.2, amp: 1.6, rng: prng(21), att: 0.4, rel: 0.4});
        noise(b, {dur: 1.95, lp: 0.4, amp: 0.2, rng: prng(22), att: 0.5, rel: 0.4});
        voice(b, {dur: 1.95, f0: 45, f1: 160, amp: 0.45, att: 0.4, rel: 0.4});
        return b;
    }],
    ['thruster', () => {
        const b = buf(1.0);
        noise(b, {dur: 1.0, lp: 0.07, amp: 1.2, rng: prng(23), att: 0.08, rel: 0.15, am: {rate: 18, depth: 0.25}});
        noise(b, {dur: 1.0, lp: 0.35, amp: 0.15, rng: prng(24), att: 0.08, rel: 0.15});
        voice(b, {dur: 1.0, f0: 60, shape: 'saw', amp: 0.15, att: 0.08, rel: 0.15});
        return b;
    }],
    ['warp', () => {
        const b = buf(1.2);
        voice(b, {dur: 1.2, f0: 150, f1: 3200, amp: 0.7, att: 0.03, rel: 0.1, fm: {ratio: 0.5, depth: 3}});
        voice(b, {dur: 1.2, f0: 75, f1: 1600, shape: 'tri', amp: 0.4, att: 0.03, rel: 0.1});
        noise(b, {dur: 1.2, lp: 0.05, lp1: 0.6, amp: 0.3, rng: prng(25), att: 0.1, rel: 0.1});
        return b;
    }],
    ['teleport', () => {
        const b = buf(0.9);
        voice(b, {dur: 0.5, f0: 300, f1: 2500, amp: 0.55, att: 0.02, rel: 0.1, am: {rate: 28, depth: 0.7}});
        [0, 1, 2, 3, 4, 5].forEach(i => {
            voice(b, {start: 0.4 + (i * 0.08), dur: 0.2, f0: midi(96 - (i * 3)), amp: 0.3, att: 0.003, rel: 0.1,
                decay: 10, vib: {rate: 30, depth: 0.02}});
        });
        return b;
    }],
    ['radar-ping', () => {
        const b = buf(1.5);
        voice(b, {dur: 1.5, f0: 1000, amp: 1, att: 0.005, rel: 0.3, decay: 4});
        voice(b, {start: 0.5, dur: 1.0, f0: 1000, amp: 0.3, att: 0.005, rel: 0.3, decay: 6});
        voice(b, {start: 0.9, dur: 0.6, f0: 1000, amp: 0.1, att: 0.005, rel: 0.3, decay: 8});
        return b;
    }],
    ['sonar', () => {
        const b = buf(1.8);
        [[0, 1], [0.7, 0.35], [1.2, 0.15]].forEach(p => {
            voice(b, {start: p[0], dur: 0.6, f0: 900, f1: 640, amp: p[1], att: 0.02, rel: 0.2, decay: 5});
            voice(b, {start: p[0], dur: 0.6, f0: 1800, f1: 1280, amp: p[1] * 0.15, att: 0.02, rel: 0.2, decay: 8});
        });
        return b;
    }],
    ['robot-talk', () => {
        const b = buf(1.0);
        const r = prng(26);
        let t = 0;
        while (t < 0.9) {
            const d = 0.06 + (r() * 0.08);
            const f = 150 + (r() * 500);
            voice(b, {start: t, dur: d, f0: f, f1: f * (0.7 + (r() * 0.8)), shape: 'square', amp: 0.35, att: 0.008,
                rel: 0.015, am: {rate: 60, depth: 0.4}});
            voice(b, {start: t, dur: d, f0: f * 2.5, fm: {ratio: 1.5, depth: 2}, amp: 0.25, att: 0.008, rel: 0.015});
            t += d + 0.02 + (r() * 0.04);
        }
        return b;
    }],
    ['computer-chatter', () => {
        const b = buf(0.9);
        const r = prng(27);
        for (let i = 0; i < 16; i++) {
            voice(b, {start: i * 0.055, dur: 0.04, f0: 600 + (Math.floor(r() * 10) * 160), shape: 'square',
                amp: 0.4, att: 0.002, rel: 0.01});
        }
        return b;
    }],

    // notes
    ['note-c4', makeNote(60)],
    ['note-d4', makeNote(62)],
    ['note-e4', makeNote(64)],
    ['note-f4', makeNote(65)],
    ['note-g4', makeNote(67)],
    ['note-a4', makeNote(69)],
    ['note-b4', makeNote(71)],
    ['note-c5', makeNote(72)]
];

// Normalize to PEAK, apply the 5 ms fades, quantize to 16-bit PCM and wrap in a WAV header.
const toWav = samples => {
    let peak = 0;
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    const gain = peak > 0 ? PEAK / peak : 1;
    const fade = Math.round(FADE * RATE);
    const data = Buffer.alloc(samples.length * 2);
    for (let i = 0; i < samples.length; i++) {
        let g = gain;
        if (i < fade) g *= i / fade;
        const j = samples.length - 1 - i;
        if (j < fade) g *= j / fade;
        data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * g * 32767))), i * 2);
    }
    const head = Buffer.alloc(44);
    head.write('RIFF', 0, 'ascii');
    head.writeUInt32LE(36 + data.length, 4);
    head.write('WAVE', 8, 'ascii');
    head.write('fmt ', 12, 'ascii');
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20); // PCM
    head.writeUInt16LE(1, 22); // mono
    head.writeUInt32LE(RATE, 24);
    head.writeUInt32LE(RATE * 2, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write('data', 36, 'ascii');
    head.writeUInt32LE(data.length, 40);
    return Buffer.concat([head, data]);
};

const main = () => {
    const verify = process.argv.includes('--verify');
    let bad = 0;
    if (!verify) fs.mkdirSync(OUT_DIR, {recursive: true});
    SOUNDS.forEach(([slug, make]) => {
        const wav = toWav(make());
        const file = path.join(OUT_DIR, `${slug}.wav`);
        if (verify) {
            if (!fs.existsSync(file) || !wav.equals(fs.readFileSync(file))) {
                console.error(`DIFFERS: ${slug}.wav`);
                bad++;
            }
        } else {
            fs.writeFileSync(file, wav);
        }
    });
    if (verify) {
        console.log(bad ? `${bad} sound(s) differ` : `verified ${SOUNDS.length} sounds byte for byte`);
        process.exit(bad ? 1 : 0);
    }
    console.log(`wrote ${SOUNDS.length} sounds to ${OUT_DIR}`);
};

main();
