#!/usr/bin/env node
/*
 * Copies the generated library (packages/arc-library/build/library/*) and the md5-named media of the default
 * project into build/library/, where arc-storage.js requests them (library/<md5>.<ext>).
 * Fails the build if a copied file's md5 is an upstream asset md5, or if a default-project file is not
 * byte-identical to the library file of the same name.
 */
const fs = require('fs');
const path = require('path');
const {loadUpstreamMd5s, md5Of} = require('../../arc-library/scripts/build-library');

const librarySource = path.resolve(__dirname, '../../arc-library/build/library');
const defaultProjectSource = path.resolve(__dirname, '../../scratch-gui/src/lib/default-project');
const target = path.resolve(__dirname, '../build/library');
const EXTENSIONS = new Set(['.svg', '.wav', '.png', '.jpg', '.jpeg', '.mp3']);

const fail = message => {
    console.error(`copy-library: ${message}`);
    process.exit(1);
};

if (!fs.existsSync(librarySource)) fail(`${librarySource} is missing: run "npm run library" first`);

const upstream = loadUpstreamMd5s();
fs.mkdirSync(target, {recursive: true});

let count = 0;
const copyChecked = (from, name) => {
    const bytes = fs.readFileSync(from);
    const md5 = md5Of(bytes);
    if (upstream.has(md5)) fail(`${name} has an upstream asset md5 (${md5})`);
    fs.writeFileSync(path.join(target, name), bytes);
    count++;
    return bytes;
};

for (const name of fs.readdirSync(librarySource)) {
    if (!EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
    copyChecked(path.join(librarySource, name), name);
}

for (const name of fs.readdirSync(defaultProjectSource)) {
    if (!EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
    const libraryFile = path.join(librarySource, name);
    if (!fs.existsSync(libraryFile)) fail(`default-project file ${name} is not in the library`);
    const bytes = copyChecked(path.join(defaultProjectSource, name), name);
    if (!bytes.equals(fs.readFileSync(libraryFile))) fail(`default-project file ${name} differs from the library file`);
}
console.log(`copy-library: ${count} file(s) -> ${target}`);
