const {sourceUrl, shortCommit, deployedDate, FALLBACK_SOURCE_URL} = require('../src/version');

describe('version', () => {
    const info = {
        repo: 'https://github.com/LCKidsLabs/sensorsjr',
        branch: 'arrowcircuits',
        commit: '0123456789abcdef0123456789abcdef01234567',
        deployedUtc: '2026-11-28T10:20:30Z'
    };

    test('source link is repo/tree/commit', () => {
        expect(sourceUrl(info)).toBe(`https://github.com/LCKidsLabs/sensorsjr/tree/${info.commit}`);
    });

    test('falls back to the branch when the version file is absent or has no commit', () => {
        expect(sourceUrl(null)).toBe('https://github.com/LCKidsLabs/sensorsjr/tree/arrowcircuits');
        expect(sourceUrl({})).toBe(FALLBACK_SOURCE_URL);
    });

    test('short commit and date', () => {
        expect(shortCommit(info)).toBe('0123456');
        expect(deployedDate(info)).toBe('2026-11-28');
        expect(shortCommit(null)).toBe('');
    });
});
