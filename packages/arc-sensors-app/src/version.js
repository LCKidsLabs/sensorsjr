/*
 * Deployed version info. Deploy-Sensors.ps1 writes arrowcircuits-version.json at the site root:
 * {"repo": "...", "branch": "...", "commit": "<40-hex>", "deployedUtc": "yyyy-MM-ddTHH:mm:ssZ"}
 */

const VERSION_URL = 'arrowcircuits-version.json';
const DEFAULT_REPO = 'https://github.com/LCKidsLabs/sensorsjr';
const DEFAULT_BRANCH = 'arrowcircuits';

const FALLBACK_SOURCE_URL = `${DEFAULT_REPO}/tree/${DEFAULT_BRANCH}`;

const sourceUrl = info => {
    if (!info || !info.commit) return FALLBACK_SOURCE_URL;
    const repo = String(info.repo || DEFAULT_REPO).replace(/\/+$/, '');
    return `${repo}/tree/${info.commit}`;
};

const shortCommit = info => (info && info.commit ? String(info.commit).slice(0, 7) : '');

const deployedDate = info => (info && info.deployedUtc ? String(info.deployedUtc).slice(0, 10) : '');

/** @returns {Promise<object|null>} the version object, or null when the file is absent (dev). */
const loadVersion = () => {
    if (typeof fetch !== 'function') return Promise.resolve(null);
    return fetch(VERSION_URL, {cache: 'no-cache'})
        .then(response => (response.ok ? response.json() : null))
        .catch(() => null);
};

module.exports = {VERSION_URL, FALLBACK_SOURCE_URL, sourceUrl, shortCommit, deployedDate, loadVersion};
