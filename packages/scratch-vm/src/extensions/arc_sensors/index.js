const formatMessage = require('format-message');
const ArgumentType = require('../../extension-support/argument-type');
const BlockType = require('../../extension-support/block-type');
const Cast = require('../../util/cast');
const ArcBoard = require('./board');

const ICON_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">' +
    '<rect x="9" y="9" width="22" height="22" rx="3" fill="#ffffff"/>' +
    '<path d="M13 5v4M20 5v4M27 5v4M13 31v4M20 31v4M27 31v4M5 13h4M5 20h4M5 27h4M31 13h4M31 20h4M31 27h4" ' +
    'stroke="#ffffff" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M12 21c2-7 3-7 5 0s3 7 5 0 3-7 6 0" fill="none" stroke="#1F7A8C" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';
const blockIconURI = `data:image/svg+xml;utf8,${encodeURIComponent(ICON_SVG)}`;

const DHT_CACHE_MS = 2000;

const round1 = n => Math.round(n * 10) / 10;

/**
 * Class for the Arrow Sensors Junior blocks.
 */
class Scratch3ArcSensorsBlocks {
    constructor (runtime) {
        this.runtime = runtime;
        this.board = runtime.arcSensors || new ArcBoard();
        runtime.arcSensors = this.board;

        this._frameCache = new Map();
        this._dhtCache = new Map();
        this._profileId = this.board.profile.id;

        runtime.on('PROJECT_STOP_ALL', () => this.board.stopAll());
        this.board.on('state', () => {
            if (this.board.profile.id !== this._profileId) {
                this._profileId = this.board.profile.id;
                if (typeof this.runtime.requestToolboxExtensionsUpdate === 'function') {
                    this.runtime.requestToolboxExtensionsUpdate();
                }
            }
        });
    }

    getInfo () {
        const pinArg = (menu, defaultValue) => ({
            type: ArgumentType.STRING,
            menu,
            defaultValue
        });
        const msg = (opcode, text) => formatMessage({
            id: `arcSensors.block.${opcode}`,
            default: text,
            description: `Text of the Sensors block ${opcode}`
        });
        const item = (menu, value, text) => ({
            text: formatMessage({
                id: `arcSensors.menu.${menu}.${value}`,
                default: text,
                description: `Menu item ${value} of ${menu}`
            }),
            value
        });
        return {
            id: 'arcSensors',
            name: formatMessage({
                id: 'arcSensors.categoryName',
                default: 'Sensors',
                description: 'Name of the Sensors extension category'
            }),
            color1: '#1F7A8C',
            color2: '#1A6878',
            color3: '#155664',
            blockIconURI,
            blocks: [
                {
                    opcode: 'connect',
                    blockType: BlockType.COMMAND,
                    text: msg('connect', 'connect to board')
                },
                {
                    opcode: 'whenConnected',
                    blockType: BlockType.HAT,
                    isEdgeActivated: true,
                    text: msg('whenConnected', 'when board connected')
                },
                {
                    opcode: 'temperature',
                    blockType: BlockType.REPORTER,
                    text: msg('temperature', 'temperature in [UNIT]'),
                    arguments: {
                        UNIT: {type: ArgumentType.STRING, menu: 'tempUnit', defaultValue: 'C'}
                    }
                },
                {
                    opcode: 'analogRead',
                    blockType: BlockType.REPORTER,
                    text: msg('analogRead', 'analog pin [PIN] as [SCALE]'),
                    arguments: {
                        PIN: pinArg('analogPin', '26'),
                        SCALE: {type: ArgumentType.STRING, menu: 'analogScale', defaultValue: 'percent'}
                    }
                },
                {
                    opcode: 'digitalRead',
                    blockType: BlockType.BOOLEAN,
                    text: msg('digitalRead', 'digital pin [PIN] is high?'),
                    arguments: {
                        PIN: pinArg('digitalPin', '14')
                    }
                },
                {
                    opcode: 'buttonPressed',
                    blockType: BlockType.BOOLEAN,
                    text: msg('buttonPressed', 'button on pin [PIN] pressed?'),
                    arguments: {
                        PIN: pinArg('digitalPin', '15')
                    }
                },
                {
                    opcode: 'whenPin',
                    blockType: BlockType.HAT,
                    isEdgeActivated: true,
                    text: msg('whenPin', 'when pin [PIN] becomes [LEVEL]'),
                    arguments: {
                        PIN: pinArg('digitalPin', '15'),
                        LEVEL: {type: ArgumentType.STRING, menu: 'level', defaultValue: 'low'}
                    }
                },
                {
                    opcode: 'setPin',
                    blockType: BlockType.COMMAND,
                    text: msg('setPin', 'turn pin [PIN] [STATE]'),
                    arguments: {
                        PIN: pinArg('digitalPin', '16'),
                        STATE: {type: ArgumentType.STRING, menu: 'onOff', defaultValue: 'on'}
                    }
                },
                {
                    opcode: 'setLed',
                    blockType: BlockType.COMMAND,
                    text: msg('setLed', 'set onboard LED [STATE]'),
                    arguments: {
                        STATE: {type: ArgumentType.STRING, menu: 'onOff', defaultValue: 'on'}
                    }
                },
                {
                    opcode: 'setPwm',
                    blockType: BlockType.COMMAND,
                    text: msg('setPwm', 'set pin [PIN] brightness to [PERCENT] %'),
                    arguments: {
                        PIN: pinArg('digitalPin', '16'),
                        PERCENT: {type: ArgumentType.NUMBER, defaultValue: 50}
                    }
                },
                {
                    opcode: 'distance',
                    blockType: BlockType.REPORTER,
                    text: msg('distance', 'distance in cm from HC-SR04 trig [TRIG] echo [ECHO]'),
                    arguments: {
                        TRIG: pinArg('digitalPin', '3'),
                        ECHO: pinArg('digitalPin', '2')
                    }
                },
                {
                    opcode: 'dht',
                    blockType: BlockType.REPORTER,
                    text: msg('dht', '[VALUE] from [TYPE] on pin [PIN]'),
                    arguments: {
                        VALUE: {type: ArgumentType.STRING, menu: 'dhtValue', defaultValue: 'temperature'},
                        TYPE: {type: ArgumentType.STRING, menu: 'dhtType', defaultValue: 'DHT11'},
                        PIN: pinArg('digitalPin', '22')
                    }
                }
            ],
            menus: {
                tempUnit: {
                    acceptReporters: false,
                    items: [{text: '°C', value: 'C'}, {text: '°F', value: 'F'}]
                },
                analogScale: {
                    acceptReporters: false,
                    items: [item('analogScale', 'percent', '0-100'), item('analogScale', 'raw', 'raw')]
                },
                analogPin: {
                    acceptReporters: true,
                    items: '_analogPinMenu'
                },
                digitalPin: {
                    acceptReporters: true,
                    items: '_digitalPinMenu'
                },
                level: {
                    acceptReporters: false,
                    items: [item('level', 'high', 'high'), item('level', 'low', 'low')]
                },
                onOff: {
                    acceptReporters: false,
                    items: [item('onOff', 'on', 'on'), item('onOff', 'off', 'off')]
                },
                dhtType: {
                    acceptReporters: false,
                    items: [{text: 'DHT11', value: 'DHT11'}, {text: 'DHT22', value: 'DHT22'}]
                },
                dhtValue: {
                    acceptReporters: false,
                    items: [
                        item('dhtValue', 'temperature', 'temperature (°C)'),
                        item('dhtValue', 'humidity', 'humidity (%)')
                    ]
                }
            }
        };
    }

    // ---- menus ----

    _pinMenu (pins) {
        const profile = this.board.profile;
        return pins.map(n => ({text: profile.pinLabel(n), value: String(n)}));
    }

    _analogPinMenu () {
        return this._pinMenu(this.board.profile.analogPins);
    }

    _digitalPinMenu () {
        return this._pinMenu(this.board.profile.digitalPins);
    }

    // ---- helpers ----

    _pin (value) {
        return Math.round(Cast.toNumber(value));
    }

    /**
     * Run a reading, shared within one frame. Resolves the value, or null when not connected or failed.
     * @param {object} command - board command
     * @returns {Promise<*>} the reading
     */
    _read (command) {
        if (!this.board.isConnected()) return Promise.resolve(null);
        const key = JSON.stringify(command);
        const now = Date.now();
        const hit = this._frameCache.get(key);
        if (hit && hit.expires > now) return hit.promise;
        const promise = this.board.run(command).catch(() => null);
        this._frameCache.set(key, {promise, expires: now + (this.runtime.currentStepTime || 33)});
        return promise;
    }

    _do (command) {
        if (!this.board.isConnected()) return Promise.resolve();
        this._frameCache.clear();
        return this.board.run(command).then(() => null, () => null);
    }

    // ---- blocks ----

    connect () {
        if (this.board.isConnected()) return null;
        return this.board.connectSerial({request: true}).then(() => null);
    }

    whenConnected () {
        return this.board.isConnected();
    }

    temperature (args) {
        return this._read({op: 'temperature'}).then(c => {
            if (typeof c !== 'number') return 0;
            return Cast.toString(args.UNIT) === 'F' ? round1((c * 9 / 5) + 32) : round1(c);
        });
    }

    analogRead (args) {
        return this._read({op: 'analogRead', pin: this._pin(args.PIN)}).then(raw => {
            if (typeof raw !== 'number') return 0;
            return Cast.toString(args.SCALE) === 'raw' ? raw : Math.round((raw / 65535) * 100);
        });
    }

    digitalRead (args) {
        return this._read({op: 'digitalRead', pin: this._pin(args.PIN), pull: 'none'}).then(v => v === 1);
    }

    buttonPressed (args) {
        return this._read({op: 'digitalRead', pin: this._pin(args.PIN), pull: 'up'}).then(v => v === 0);
    }

    whenPin (args) {
        const pin = this._pin(args.PIN);
        this.board.watchPin(pin);
        const level = this.board.pinLevel(pin);
        if (level === null) return false;
        return level === (Cast.toString(args.LEVEL) === 'high' ? 1 : 0);
    }

    setPin (args) {
        const value = Cast.toString(args.STATE) === 'on' ? 1 : 0;
        return this._do({op: 'digitalWrite', pin: this._pin(args.PIN), value});
    }

    setLed (args) {
        return this._do({op: 'led', value: Cast.toString(args.STATE) === 'on' ? 1 : 0});
    }

    setPwm (args) {
        const percent = Math.max(0, Math.min(100, Cast.toNumber(args.PERCENT)));
        return this._do({op: 'pwm', pin: this._pin(args.PIN), percent});
    }

    distance (args) {
        return this._read({op: 'distance', trig: this._pin(args.TRIG), echo: this._pin(args.ECHO)})
            .then(cm => (typeof cm === 'number' ? cm : 0));
    }

    dht (args) {
        const type = Cast.toString(args.TYPE) === 'DHT22' ? 'DHT22' : 'DHT11';
        const pin = this._pin(args.PIN);
        const key = `${type}:${pin}`;
        const now = Date.now();
        let hit = this._dhtCache.get(key);
        if (!this.board.isConnected()) return Promise.resolve(0);
        if (!hit || hit.expires <= now) {
            const promise = this.board.run({op: 'dht', type, pin}).catch(() => null);
            hit = {promise, expires: now + DHT_CACHE_MS};
            this._dhtCache.set(key, hit);
            promise.then(r => {
                if (!r && this._dhtCache.get(key) === hit) this._dhtCache.delete(key);
            });
        }
        const which = Cast.toString(args.VALUE) === 'humidity' ? 'humidity' : 'temperature';
        return hit.promise.then(r => (r && typeof r[which] === 'number' ? r[which] : 0));
    }
}

module.exports = Scratch3ArcSensorsBlocks;
