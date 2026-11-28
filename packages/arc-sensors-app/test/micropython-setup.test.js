const fs = require('fs');
const path = require('path');

const appDir = path.resolve(__dirname, '..');
const pagePath = path.join(appDir, 'src', 'micropython-setup.html');
const webpackPath = path.join(appDir, 'webpack.config.js');
const SETUP_URL = 'https://www.raspberrypi.com/documentation/microcontrollers/micropython.html';

describe('micropython-setup.html', () => {
    const exists = fs.existsSync(pagePath);
    const html = exists ? fs.readFileSync(pagePath, 'utf8') : '';

    test('the page exists', () => {
        expect(exists).toBe(true);
    });

    test('has en, es, fr and ru sections with matching id and lang', () => {
        const openTags = html.match(/<section\b[^>]*>/g) || [];
        for (const code of ['en', 'es', 'fr', 'ru']) {
            const tag = openTags.find(t => new RegExp(`\\bid="${code}"`).test(t) && new RegExp(`\\blang="${code}"`).test(t));
            expect(tag).toBeDefined();
        }
    });

    test('links the official raspberrypi.com MicroPython page', () => {
        expect(html).toContain(SETUP_URL);
    });

    test('loads no external script', () => {
        expect(html).not.toMatch(/<script[^>]*\bsrc\s*=/i);
    });

    test('does not mention or link Scratch', () => {
        expect(html.toLowerCase()).not.toContain('scratch.mit.edu');
    });

    test('the webpack config copies the page into the build root', () => {
        expect(fs.readFileSync(webpackPath, 'utf8')).toContain('micropython-setup.html');
    });
});
