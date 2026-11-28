import sensors from '../../../src/lib/arc-l10n/sensors.json';

const LANGUAGES = ['en', 'es', 'fr', 'ru'];
const PLACEHOLDER = /\{\w+\}|\[[A-Z_]+\]/g;
const placeholders = text => (text.match(PLACEHOLDER) || []).sort();

describe('arc-l10n sensors.json', () => {
    test('has en, es, fr and ru', () => {
        expect(Object.keys(sensors).sort()).toEqual(LANGUAGES.slice().sort());
    });

    test('every language has exactly the keys of en', () => {
        const keys = Object.keys(sensors.en).sort();
        expect(keys.length).toBeGreaterThan(50);
        LANGUAGES.forEach(language => {
            expect(Object.keys(sensors[language]).sort()).toEqual(keys);
        });
    });

    test('no value is empty', () => {
        LANGUAGES.forEach(language => {
            Object.keys(sensors[language]).forEach(key => {
                expect(typeof sensors[language][key]).toBe('string');
                expect(sensors[language][key].trim()).not.toBe('');
            });
        });
    });

    test('placeholders are preserved in every language', () => {
        Object.keys(sensors.en).forEach(key => {
            const expected = placeholders(sensors.en[key]);
            LANGUAGES.forEach(language => {
                expect({key, language, found: placeholders(sensors[language][key])})
                    .toEqual({key, language, found: expected});
            });
        });
    });

    test('has the keys the contract names', () => {
        const required = [
            'gui.extension.arcSensors.name',
            'gui.extension.arcSensors.description',
            'arcSensors.categoryName',
            'arcSensors.board.label',
            'arcSensors.board.setup',
            'arcSensors.error.portBusy',
            'arcSensors.sim.expand'
        ];
        ['connect', 'whenConnected', 'temperature', 'analogRead', 'digitalRead', 'buttonPressed',
            'whenPin', 'setPin', 'setLed', 'setPwm', 'distance', 'dht']
            .forEach(opcode => required.push(`arcSensors.block.${opcode}`));
        ['analogScale.percent', 'analogScale.raw', 'level.high', 'level.low', 'onOff.on', 'onOff.off',
            'dhtValue.temperature', 'dhtValue.humidity']
            .forEach(item => required.push(`arcSensors.menu.${item}`));
        required.forEach(key => expect(sensors.en).toHaveProperty([key]));
    });

    test('the portBusy message says only one page can use a board at a time', () => {
        expect(sensors.en['arcSensors.error.portBusy']).toMatch(/one page can use a board at a time/);
    });
});
