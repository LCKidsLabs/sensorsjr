const EventEmitter = require('events');

const BUTTON_PIN = 15;

class SimBoard extends EventEmitter {
    constructor () {
        super();
        this._state = SimBoard.initialState();
    }

    static initialState () {
        return {
            temperatureC: 22,
            humidity: 45,
            distanceCm: 50,
            analog: {26: 50, 27: 25, 28: 75},
            switches: {14: false, 16: false},
            buttonPressed: false,
            led: false,
            outputs: {}
        };
    }

    getState () {
        const s = this._state;
        return Object.assign({}, s, {
            analog: Object.assign({}, s.analog),
            switches: Object.assign({}, s.switches),
            outputs: JSON.parse(JSON.stringify(s.outputs))
        });
    }

    set (patch) {
        const s = this._state;
        const p = patch || {};
        Object.keys(p).forEach(key => {
            if (key === 'analog' || key === 'switches') {
                Object.assign(s[key], p[key]);
            } else if (key !== 'outputs') {
                s[key] = p[key];
            }
        });
        this.emit('change', this.getState());
    }

    _level (pin, pull) {
        const s = this._state;
        if (pin === BUTTON_PIN) return s.buttonPressed ? 0 : 1;
        if (Object.prototype.hasOwnProperty.call(s.switches, pin)) return s.switches[pin] ? 1 : 0;
        return pull === 'up' ? 1 : 0;
    }

    _changed () {
        this.emit('change', this.getState());
    }

    _exec (command) {
        const s = this._state;
        switch (command.op) {
        case 'identify':
            return {machine: 'Arrow Sensors Junior simulated board', implementation: 'micropython'};
        case 'temperature':
            return s.temperatureC;
        case 'analogRead': {
            const percent = s.analog[command.pin];
            return Math.round((Number(percent) || 0) * 655.35);
        }
        case 'digitalRead':
            return this._level(command.pin, command.pull);
        case 'readPins': {
            const out = {};
            (command.pins || []).forEach(pin => {
                out[pin] = this._level(pin, command.pull);
            });
            return out;
        }
        case 'digitalWrite':
            s.outputs[command.pin] = {mode: 'digital', value: command.value ? 1 : 0};
            this._changed();
            return null;
        case 'led':
            s.led = !!command.value;
            this._changed();
            return null;
        case 'pwm': {
            const percent = Math.max(0, Math.min(100, Number(command.percent) || 0));
            s.outputs[command.pin] = {mode: 'pwm', value: percent};
            this._changed();
            return null;
        }
        case 'distance':
            return s.distanceCm;
        case 'dht':
            return {temperature: s.temperatureC, humidity: s.humidity};
        default:
            throw new Error(`Unknown command ${command.op}`);
        }
    }

    run (command) {
        try {
            return Promise.resolve(this._exec(command));
        } catch (e) {
            return Promise.reject(e);
        }
    }
}

module.exports = SimBoard;
module.exports.SimBoard = SimBoard;
