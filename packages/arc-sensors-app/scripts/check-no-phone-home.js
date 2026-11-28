#!/usr/bin/env node
/*
 * Fails the build when the built site contains a reference to a Scratch-hosted service or tracker.
 * Scans every text file in build/ (.js .css .html .json .svg .txt .md), skipping *.map.
 * Allowlist (no-phone-home-allowlist.json): [{file: <glob relative to build/>, pattern, reason}] - license text only.
 *
 * Usage: node check-no-phone-home.js [buildDir] [allowlistFile]
 */
const fs = require('fs');
const path = require('path');

const PATTERNS = ['scratch.mit.edu', 'cdn.assets.scratch.mit.edu', 'googletagmanager', 'wistia', 'vimeo'];
const TEXT_EXTENSIONS = new Set(['.js', '.css', '.html', '.json', '.svg', '.txt', '.md']);

const globToRegExp = glob => {
    let source = '';
    for (let i = 0; i < glob.length; i++) {
        const c = glob[i];
        if (c === '*') {
            if (glob[i + 1] === '*') {
                source += '.*';
                i++;
                if (glob[i + 1] === '/') i++;
            } else {
                source += '[^/]*';
            }
        } else if (c === '?') {
            source += '[^/]';
        } else {
            source += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
        }
    }
    return new RegExp(`^${source}$`);
};

const walk = (dir, out) => {
    for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full, out);
        else out.push(full);
    }
    return out;
};

/**
 * @param {string} buildDir Directory to scan.
 * @param {object[]} allowlist Allowlist entries.
 * @returns {string[]} "file: pattern" for each hit that is not allowlisted.
 */
const scan = (buildDir, allowlist) => {
    const allowed = (allowlist || []).map(entry => ({
        file: globToRegExp(entry.file),
        pattern: String(entry.pattern).toLowerCase()
    }));
    const hits = [];
    for (const full of walk(buildDir, [])) {
        const name = path.basename(full);
        if (name.endsWith('.map') || !TEXT_EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
        const rel = path.relative(buildDir, full).split(path.sep).join('/');
        const text = fs.readFileSync(full, 'utf8').toLowerCase();
        for (const pattern of PATTERNS) {
            if (!text.includes(pattern)) continue;
            if (allowed.some(a => a.file.test(rel) && a.pattern === pattern)) continue;
            hits.push(`${rel}: ${pattern}`);
        }
    }
    return hits;
};

const main = () => {
    const buildDir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'build'));
    const allowlistFile = path.resolve(process.argv[3] || path.join(__dirname, 'no-phone-home-allowlist.json'));
    if (!fs.existsSync(buildDir)) {
        console.error(`check-no-phone-home: ${buildDir} does not exist`);
        process.exit(1);
    }
    const allowlist = JSON.parse(fs.readFileSync(allowlistFile, 'utf8'));
    const hits = scan(buildDir, allowlist);
    if (hits.length) {
        console.error(`check-no-phone-home: ${hits.length} forbidden reference(s) in ${buildDir}:`);
        hits.forEach(hit => console.error(`  ${hit}`));
        process.exit(1);
    }
    console.log('check-no-phone-home: clean');
};

if (require.main === module) main();

module.exports = {PATTERNS, scan, globToRegExp};
