#!/usr/bin/env node
/*
 * Copies the default project's media (md5-named .svg/.wav/.png/.jpg/.mp3) from scratch-gui into build/library/,
 * where arc-storage.js requests them (library/<md5>.<ext>). Phase 1 ships only these.
 */
const fs = require('fs');
const path = require('path');

const source = path.resolve(__dirname, '../../scratch-gui/src/lib/default-project');
const target = path.resolve(__dirname, '../build/library');
const EXTENSIONS = new Set(['.svg', '.wav', '.png', '.jpg', '.jpeg', '.mp3']);

fs.mkdirSync(target, {recursive: true});
let count = 0;
for (const name of fs.readdirSync(source)) {
    if (!EXTENSIONS.has(path.extname(name).toLowerCase())) continue;
    fs.copyFileSync(path.join(source, name), path.join(target, name));
    count++;
}
console.log(`copy-library: ${count} file(s) -> ${target}`);
