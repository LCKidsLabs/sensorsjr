/* eslint-disable no-console, no-undef, @stylistic/max-len, @stylistic/newline-per-chained-call, arrow-parens */
/* eslint-disable @typescript-eslint/require-await, jsdoc/no-undefined-types */
/**
 * Takes the step images of the getStarted, sensorsIntro, buttonGame and trafficLight decks.
 *
 * Serves packages/arc-sensors-app/build on a local port, drives Chromium (Playwright) through the
 * editor's own UI (language via ?locale=, project via File > Load from your computer) and writes
 * <deckId>-<n>-<slug>.<locale>.png, at most 900 px wide. A fixture with a "thumbnail" also gets its
 * deck thumbnail, arc-thumbnails/<deckId>.png (300 x 176, the costume on the deck gradient).
 * Hardware photos (trafficLight steps 1-5) are not screenshots and are not written here.
 *
 *   node screenshots/take-screenshots.js [--locale=en] [--deck=<deckId>] [--out=<dir>]
 *
 * Costumes and the backdrop are looked up by name in packages/arc-library/index/*.json at run time,
 * so the same fixtures give the final images once the library is rebuilt.
 *
 * The editor only opens for a signed-in member, so every page gets a small fake portal (page.route on
 * https://arrowcircuits.com/api/**, as in e2e/portal.e2e.js): signed in, a blank current project, and
 * every save accepted. Nothing leaves the machine.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const childProcess = require('child_process');

const APP_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(APP_DIR, 'build');
const LIBRARY_INDEX_DIR = path.resolve(APP_DIR, '..', 'arc-library', 'index');
const DEFAULT_OUT = path.resolve(APP_DIR, '..', 'scratch-gui', 'src', 'lib', 'libraries', 'decks', 'arc-steps');
const DEFAULT_THUMB_OUT = path.resolve(DEFAULT_OUT, '..', 'arc-thumbnails');
const FIXTURE_NAMES = ['get-started.json', 'sensors-intro.json', 'button-game.json', 'traffic-light.json'];

const ALL_LOCALES = ['en', 'es', 'fr', 'ru'];
const VIEWPORT = {width: 1280, height: 800}; // a fixture may ask for a taller one ("viewport")
const MAX_WIDTH = 900;
const MAX_BYTES = 200 * 1024;

// Phase 1 build fallbacks (used, with a warning, when the library index lacks a name).
const FALLBACK_COSTUME = {assetId: '38fc42858ba877b1a2edd5614264cbc7', dataFormat: 'svg', rotationCenterX: 40, rotationCenterY: 80};
const FALLBACK_BACKDROP = {assetId: '373aad46a05f3ffbeecac8ef4f06b8f7', dataFormat: 'svg', rotationCenterX: 240, rotationCenterY: 180};

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.wav': 'audio/wav',
    '.mp3': 'audio/mpeg',
    '.wasm': 'application/wasm',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.txt': 'text/plain; charset=utf-8',
    '.map': 'application/json'
};

// ---------------------------------------------------------------- fake portal

const PORTAL = 'https://arrowcircuits.com';
const PORTAL_PROJECT_ID = '11111111-2222-4333-8444-555555555555';

const blankProject = () => JSON.stringify({
    targets: [{
        isStage: true,
        name: 'Stage',
        variables: {},
        lists: {},
        broadcasts: {},
        blocks: {},
        comments: {},
        currentCostume: 0,
        // the Space backdrop, which the editor has in its built-in default project cache
        costumes: [{
            assetId: '828487a219b08b21fb7e60c049b28d64', name: 'Space', md5ext: '828487a219b08b21fb7e60c049b28d64.svg',
            dataFormat: 'svg', bitmapResolution: 1, rotationCenterX: 240, rotationCenterY: 180
        }],
        sounds: [],
        volume: 100,
        layerOrder: 0,
        tempo: 60,
        videoTransparency: 50,
        videoState: 'on',
        textToSpeechLanguage: null
    }],
    monitors: [],
    extensions: [],
    meta: {semver: '3.0.0', vm: '0.2.0', agent: 'arc-sensors-screenshots'}
});

const portalProject = () => ({
    id: PORTAL_PROJECT_ID,
    name: 'Screenshots',
    board: null,
    xml: null,
    python: null,
    savedUtc: '2026-01-01T00:00:00Z',
    createdAtUtc: '2026-01-01T00:00:00Z',
    shareToken: null,
    editor: 'sensors',
    projectJson: blankProject(),
    hasThumbnail: false
});

const fakePortal = page => page.route(`${PORTAL}/api/**`, route => {
    const request = route.request();
    const cors = {
        'Access-Control-Allow-Origin': request.headers().origin || '*',
        'Access-Control-Allow-Credentials': 'true',
        'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
    };
    const json = (status, body) => route.fulfill({status, headers: cors, contentType: 'application/json', body: JSON.stringify(body)});
    const method = request.method();
    if (method === 'OPTIONS') return route.fulfill({status: 204, headers: cors});
    const p = new URL(request.url()).pathname.replace(/^\/api\/portal/, '');
    if (method === 'GET' && p === '/me') return json(200, {authenticated: true, displayName: 'Student', roles: ['Member']});
    if (method === 'GET' && p === '/antiforgery') return json(200, {headerName: 'X-CSRF-TOKEN', requestToken: 'screenshots'});
    if (method === 'GET' && (p === '/projects/current' || /^\/projects\/[0-9a-f-]{36}$/.test(p))) return json(200, portalProject());
    if (method === 'POST' && p === '/projects') return json(201, portalProject());
    if (method === 'PUT' && /^\/projects\/assets\//.test(p)) return json(201, {});
    if (method === 'PUT' && /^\/projects\/[0-9a-f-]{36}$/.test(p)) return json(200, {id: PORTAL_PROJECT_ID, savedUtc: new Date().toISOString()});
    if (method === 'PUT' && /\/name$/.test(p)) return json(200, {id: PORTAL_PROJECT_ID, name: 'Screenshots'});
    if (method === 'PUT') return route.fulfill({status: 204, headers: cors});
    return json(404, {code: 'unknown'});
});

const fail = message => {
    console.error(`take-screenshots: ${message}`);
    process.exit(1);
};

const parseArgs = argv => {
    const options = {locales: ALL_LOCALES, out: DEFAULT_OUT, thumbOut: DEFAULT_THUMB_OUT, deck: null};
    // `npm run screenshots --locale=en` (no `--`) reaches the script as npm_config_locale.
    if (ALL_LOCALES.includes(process.env.npm_config_locale)) options.locales = [process.env.npm_config_locale];
    for (const arg of argv) {
        let m = /^--locale=(.+)$/.exec(arg);
        if (m) {
            if (!ALL_LOCALES.includes(m[1])) fail(`unknown locale "${m[1]}" (use ${ALL_LOCALES.join(', ')})`);
            options.locales = [m[1]];
        } else if ((m = /^--deck=(.+)$/.exec(arg))) {
            options.deck = m[1];
        } else if ((m = /^--out=(.+)$/.exec(arg))) {
            options.out = path.resolve(m[1]);
            options.thumbOut = options.out;
        } else {
            fail(`unknown argument "${arg}"`);
        }
    }
    return options;
};

const requireFirst = names => {
    for (const name of names) {
        try {
            return require(name);
        } catch (e) {
            // try the next one
        }
    }
    return null;
};

const startServer = () => new Promise(resolve => {
    const root = path.resolve(BUILD_DIR);
    const server = http.createServer((req, res) => {
        let pathname = '/';
        try {
            pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        } catch (e) {
            res.writeHead(400);
            res.end();
            return;
        }
        if (pathname.endsWith('/')) pathname += 'index.html';
        const file = path.resolve(root, `.${pathname}`);
        if (file !== root && !file.startsWith(root + path.sep)) {
            res.writeHead(403);
            res.end();
            return;
        }
        fs.readFile(file, (err, data) => {
            if (err) {
                res.writeHead(404);
                res.end('not found');
                return;
            }
            res.writeHead(200, {
                'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
                'Cache-Control': 'no-store'
            });
            res.end(data);
        });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
});

const launchBrowser = async chromium => {
    const options = {args: ['--no-sandbox', '--disable-dev-shm-usage']};
    try {
        return await chromium.launch(options);
    } catch (e) {
        if (!/Executable doesn't exist|playwright install/i.test(String(e && e.message))) throw e;
        console.log('Chromium is missing; running "npx playwright install chromium"...');
        const result = childProcess.spawnSync('npx', ['playwright', 'install', 'chromium'], {
            stdio: 'inherit', shell: process.platform === 'win32'
        });
        if (result.status !== 0) fail('"npx playwright install chromium" failed');
        return chromium.launch(options);
    }
};

// ---------------------------------------------------------------- fixtures

const readIndex = name => {
    try {
        return JSON.parse(fs.readFileSync(path.join(LIBRARY_INDEX_DIR, `${name}.json`), 'utf8'));
    } catch (e) {
        return [];
    }
};

const makeLookup = () => {
    const costumes = readIndex('costumes');
    const backdrops = readIndex('backdrops');
    const warned = new Set();
    const warn = message => {
        if (!warned.has(message)) {
            warned.add(message);
            console.warn(`warning: ${message}`);
        }
    };
    const find = (items, name, fallback, kind) => {
        const lower = name.toLowerCase();
        const item = items.find(i => i.name === name) || items.find(i => String(i.name).toLowerCase() === lower);
        if (item) {
            return {
                assetId: item.assetId,
                dataFormat: item.dataFormat,
                rotationCenterX: item.rotationCenterX,
                rotationCenterY: item.rotationCenterY
            };
        }
        warn(`${kind} "${name}" is not in packages/arc-library/index; using the Phase 1 fallback`);
        return fallback;
    };
    return {
        costume: name => find(costumes, name, FALLBACK_COSTUME, 'costume'),
        backdrop: name => find(backdrops, name, FALLBACK_BACKDROP, 'backdrop')
    };
};

const asset = (entry, name) => ({
    assetId: entry.assetId,
    name,
    md5ext: `${entry.assetId}.${entry.dataFormat}`,
    dataFormat: entry.dataFormat,
    bitmapResolution: 1,
    rotationCenterX: entry.rotationCenterX,
    rotationCenterY: entry.rotationCenterY
});

/**
 * Builds the project.json for a step: blocks are chained in list order, the first one is top level.
 * @param {object} fixture the parsed get-started.json
 * @param {object} step one entry of fixture.steps
 * @param {object} lookup costume/backdrop resolver
 * @returns {object} an sb3 project.json
 */
const buildProject = (fixture, step, lookup) => {
    const blocks = {};
    const list = step.blocks || [];
    // Sensors decks give the whole block map in sb3 form (menus, substacks, reporters); see fixtures/*.json.
    if (step.rawBlocks) Object.assign(blocks, JSON.parse(JSON.stringify(step.rawBlocks)));
    list.forEach((def, i) => {
        const block = {
            opcode: def.opcode,
            next: i + 1 < list.length ? list[i + 1].id : null,
            parent: i === 0 ? null : list[i - 1].id,
            inputs: def.inputs ? JSON.parse(JSON.stringify(def.inputs)) : {},
            fields: {},
            shadow: false,
            topLevel: i === 0
        };
        if (i === 0) {
            block.x = def.x;
            block.y = def.y;
        }
        if (def.costumeMenu) {
            const menuId = `${def.id}-menu`;
            block.inputs.COSTUME = [1, menuId];
            blocks[menuId] = {
                opcode: 'looks_costume',
                next: null,
                parent: def.id,
                inputs: {},
                fields: {COSTUME: [def.costumeMenu, null]},
                shadow: true,
                topLevel: false
            };
        }
        blocks[def.id] = block;
    });

    const costumeNames = step.costumes || fixture.costumes || [fixture.sprite.costume];
    const costumes = costumeNames.map(name => asset(lookup.costume(name), name));
    const backdrop = asset(lookup.backdrop(fixture.stage.backdrop), fixture.stage.backdrop);

    return {
        targets: [
            {
                isStage: true,
                name: 'Stage',
                variables: {},
                lists: {},
                broadcasts: {},
                blocks: {},
                comments: {},
                currentCostume: 0,
                costumes: [backdrop],
                sounds: [],
                volume: 100,
                layerOrder: 0,
                tempo: 60,
                videoTransparency: 50,
                videoState: 'on',
                textToSpeechLanguage: null
            },
            {
                isStage: false,
                name: fixture.sprite.name,
                variables: JSON.parse(JSON.stringify(fixture.variables || {})),
                lists: {},
                broadcasts: {},
                blocks,
                comments: {},
                currentCostume: 0,
                costumes,
                sounds: [],
                volume: 100,
                layerOrder: 1,
                visible: true,
                x: fixture.sprite.x,
                y: fixture.sprite.y,
                size: 100,
                direction: 90,
                draggable: false,
                rotationStyle: 'all around'
            }
        ],
        monitors: [],
        extensions: fixture.board === 'sim' ? ['arcSensors'] : [],
        meta: {semver: '3.0.0', vm: '0.2.0', agent: 'arc-sensors-screenshots'}
    };
};

const buildSb3 = async (JSZip, project) => {
    const zip = new JSZip();
    zip.file('project.json', JSON.stringify(project));
    const seen = new Set();
    for (const target of project.targets) {
        for (const item of target.costumes) {
            if (seen.has(item.md5ext)) continue;
            seen.add(item.md5ext);
            const file = path.join(BUILD_DIR, 'library', item.md5ext);
            if (!fs.existsSync(file)) fail(`asset ${item.md5ext} is not in ${path.join(BUILD_DIR, 'library')}`);
            zip.file(item.md5ext, fs.readFileSync(file));
        }
    }
    return zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'});
};

// ---------------------------------------------------------------- images

/**
 * Composes PNG parts side by side (white gap, white background) and scales the result down to
 * MAX_WIDTH, in a throwaway page, so no image library is needed.
 * @param {object} browser Playwright browser
 * @param {Buffer[]} parts PNG buffers
 * @returns {Promise<Buffer>} a PNG
 */
const composeImage = async (browser, parts) => {
    const page = await browser.newPage();
    try {
        const dataUrl = await page.evaluate(async ({urls, maxWidth, gap}) => {
            const images = await Promise.all(urls.map(url => new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = url;
            })));
            const width = images.reduce((sum, img) => sum + img.width, 0) + (gap * (images.length - 1));
            const height = Math.max(...images.map(img => img.height));
            const scale = Math.min(1, maxWidth / width);
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(width * scale);
            canvas.height = Math.round(height * scale);
            const ctx = canvas.getContext('2d');
            ctx.imageSmoothingQuality = 'high';
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            let x = 0;
            for (const img of images) {
                ctx.drawImage(img, x * scale, 0, img.width * scale, img.height * scale);
                x += img.width + gap;
            }
            return canvas.toDataURL('image/png');
        }, {
            urls: parts.map(buf => `data:image/png;base64,${buf.toString('base64')}`),
            maxWidth: MAX_WIDTH,
            gap: 14
        });
        return Buffer.from(dataUrl.split(',')[1], 'base64');
    } finally {
        await page.close();
    }
};

/**
 * Draws a deck thumbnail: the costume, centred on the deck gradient, 300 x 176.
 * @param {object} browser Playwright browser
 * @param {Buffer} svg the costume file
 * @returns {Promise<Buffer>} a PNG
 */
const makeThumbnail = async (browser, svg) => {
    const page = await browser.newPage();
    try {
        const dataUrl = await page.evaluate(async url => {
            const img = await new Promise((resolve, reject) => {
                const i = new Image();
                i.onload = () => resolve(i);
                i.onerror = reject;
                i.src = url;
            });
            const canvas = document.createElement('canvas');
            canvas.width = 300;
            canvas.height = 176;
            const ctx = canvas.getContext('2d');
            const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
            gradient.addColorStop(0, '#1c2a55');
            gradient.addColorStop(1, '#3a4f8f');
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            const scale = Math.min(140 / img.height, 220 / img.width);
            const w = img.width * scale;
            const h = img.height * scale;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
            return canvas.toDataURL('image/png');
        }, `data:image/svg+xml;base64,${svg.toString('base64')}`);
        return Buffer.from(dataUrl.split(',')[1], 'base64');
    } finally {
        await page.close();
    }
};

const box = async (page, selector) => {
    const handle = page.locator(selector).first();
    await handle.waitFor({state: 'visible', timeout: 30000});
    const b = await handle.boundingBox();
    if (!b) fail(`no bounding box for ${selector}`);
    return b;
};

const SEL = {
    blocksWrapper: '[class*="blocks-wrapper"]',
    stage: '[class*="stage-wrapper_stage-canvas-wrapper"]',
    flag: '[class*="green-flag_green-flag"]',
    spriteAdd: '[class*="sprite-selector_add-button"] [class*="action-menu_main-button"]',
    libraryModal: '[class*="modal_modal-content"]',
    libraryItem: '[class*="library-item_library-item"]',
    libraryTag: '[class*="library_tag-wrapper"] > *',
    topStack: '.blocklySvg > .blocklyWorkspace > .blocklyBlockCanvas > .blocklyDraggable',
    flyout: '.blocklyFlyout >> visible=true'
};

// Menu bar buttons are Settings, File, Edit: File is the second, whatever the language.
const FILE_BUTTON = '[class*="menu-bar_menu-bar-item"][aria-expanded]:not([data-arc])';

const snap = async (page, rect) => page.screenshot({
    clip: {x: Math.floor(rect.x), y: Math.floor(rect.y), width: Math.ceil(rect.width), height: Math.ceil(rect.height)}
});

const loadProject = async (page, sb3) => {
    // "Load from your computer" is the second-to-last item of the File menu (New, Open…, Load,
    // Save), so every locale works by position.
    const fileButton = page.locator(FILE_BUTTON).nth(1);
    await fileButton.click();
    const items = fileButton.locator('[data-menu-item="true"]');
    await items.first().waitFor({state: 'visible'});
    const load = items.nth((await items.count()) - 2);
    const chooserPromise = page.waitForEvent('filechooser');
    await load.click();
    const chooser = await chooserPromise;
    await chooser.setFiles({name: 'getStarted.sb3', mimeType: 'application/octet-stream', buffer: sb3});
};

const waitForProject = async (page, step, spriteName) => {
    await page.waitForFunction(() => !document.querySelector('[class*="loader_background"]'), null, {timeout: 60000});
    await page.waitForSelector(`${SEL.blocksWrapper} .blocklyWorkspace`, {timeout: 30000});
    const wanted = (step.blocks || []).length ||
        Object.values(step.rawBlocks || {}).filter(b => !b.shadow).length;
    if (wanted) {
        await page.waitForFunction(
            n => document.querySelectorAll('.blocklySvg > .blocklyWorkspace > .blocklyBlockCanvas .blocklyDraggable').length >= n,
            wanted, {timeout: 30000}
        );
    }
    await page.waitForFunction(
        name => Array.from(document.querySelectorAll('[class*="sprite-info"], [class*="sprite-selector-item_sprite-name"]'))
            .some(el => el.textContent.includes(name) || (el.value || '').includes(name)),
        spriteName, {timeout: 30000}
    ).catch(() => null);
    await page.waitForTimeout(1200); // costume and backdrop rendering
    // Close the File menu that the load left open (a click on empty workspace).
    const work = await box(page, SEL.blocksWrapper);
    await page.mouse.click(work.x + work.width - 40, work.y + work.height - 40);
    await page.waitForTimeout(300);
    // The workspace may open scrolled; drag the stack (by its left edge) to the top left of the code area.
    if (wanted) {
        const stack = await box(page, '.blocklySvg > .blocklyWorkspace > .blocklyBlockCanvas > .blocklyDraggable');
        const targetX = work.x + 330;
        const targetY = work.y + 40;
        await page.mouse.move(stack.x + 5, stack.y + 12);
        await page.mouse.down();
        await page.mouse.move(stack.x + 5 + ((targetX - stack.x) / 2), stack.y + 12 + ((targetY - stack.y) / 2), {steps: 5});
        await page.mouse.move(targetX + 5, targetY + 12, {steps: 5});
        await page.mouse.up();
    }
    await page.waitForTimeout(300);
};

let englishLabel = null; // the first flyout heading in English, to prove the other languages switched

const SIM = {
    control: '[data-arc="board-control"]',
    button: '[data-arc="board-button"]',
    simulate: '[data-arc="board-simulate"]',
    panel: '[data-arc="sim-panel"]',
    temperature: '[data-arc="sim-temperature"]',
    distance: '[data-arc="sim-distance"]',
    press: '[data-arc="sim-button-15"]',
    led: '[data-arc="sim-led"]'
};

// Holds the simulated Button GP15 (press and hold) for ms milliseconds.
const pressButton = async (page, ms) => {
    const b = await box(page, SIM.press);
    await page.mouse.move(b.x + (b.width / 2), b.y + (b.height / 2));
    await page.mouse.down();
    await page.waitForTimeout(ms);
    await page.mouse.up();
};

// The simulated Distance slider is logarithmic (sim-panel.jsx): its value is a position from 0 to
// DISTANCE_STEPS, not centimetres. Keep these in step with sim-panel.jsx.
const DISTANCE_MIN_CM = 2;
const DISTANCE_MAX_CM = 400;
const DISTANCE_STEPS = 2500;
const distanceToSlider = cm => Math.round(
    DISTANCE_STEPS * Math.log(Math.max(DISTANCE_MIN_CM, Math.min(DISTANCE_MAX_CM, cm)) / DISTANCE_MIN_CM) /
    Math.log(DISTANCE_MAX_CM / DISTANCE_MIN_CM)
);

const setSimDistance = async (page, cm) => {
    await page.locator(SIM.distance).first().fill(String(distanceToSlider(cm)));
    await page.waitForFunction(
        ([selector, text]) => (document.querySelector(selector).getAttribute('aria-valuetext') || '') === text,
        [SIM.distance, `${cm} cm`], {timeout: 5000}
    ).catch(() => console.warn(`warning: the Distance slider does not read ${cm} cm`));
};

// The stage and the simulated board panel under it, as one rectangle.
const stageColumn = async page => {
    const stage = await box(page, SEL.stage);
    const panel = await box(page, SIM.panel);
    const bottom = Math.max(stage.y + stage.height, panel.y + panel.height);
    return {x: stage.x, y: stage.y, width: Math.max(stage.width, panel.width), height: bottom - stage.y};
};

const takeStep = async (browser, page, step, fixture, sb3, locale) => {
    if (fixture.board === 'sim' && step.crop !== 'board') {
        await page.waitForSelector(`${SIM.control}[data-kind="sim"]`, {timeout: 30000});
    }
    await loadProject(page, sb3);
    await waitForProject(page, step, fixture.sprite.name);
    const label = await page.locator('.blocklyFlyoutLabelText').first().textContent();
    if (locale === 'en') {
        englishLabel = label;
    } else if (label === englishLabel) {
        console.warn(`warning: the UI still looks English for ${locale} ("${label}")`);
    }

    if (step.clickFlag) {
        await page.locator(SEL.flag).first().click();
        await page.waitForTimeout(700); // the say bubble is up for 2 seconds
    }
    if (step.simDistances) {
        // One stage-and-board picture per distance, side by side.
        const parts = [];
        for (const cm of step.simDistances) {
            await setSimDistance(page, cm);
            await page.waitForTimeout(900); // the forever loop reads the new distance and switches costume
            parts.push(await snap(page, await stageColumn(page)));
        }
        return composeImage(browser, parts);
    }
    if (step.simTemperature !== undefined) {
        await page.locator(SIM.temperature).first().fill(String(step.simTemperature));
        await page.waitForTimeout(700); // the forever loop says the new reading
    }
    if (step.presses) {
        // Each press is held long enough for the 20 Hz pin poller and for repeat-until to see it.
        for (let n = 0; n < step.presses; n++) {
            await pressButton(page, 450);
            await page.waitForTimeout(n + 1 < step.presses ? 900 : 700);
        }
        if (step.waitLed) {
            await page.waitForSelector(`${SIM.led}[data-on="true"]`, {timeout: 5000}).catch(() => {
                console.warn('warning: the simulated LED is not on');
            });
        }
    }
    if (step.openCategory) {
        await page.locator(`.blocklyToolboxCategoryContainer[id="${step.openCategory}"] .blocklyToolboxCategory`).first().click();
        await page.waitForTimeout(800); // the flyout scrolls to the category
    }
    if (step.holdButton) {
        const b = await box(page, SIM.press);
        await page.mouse.move(b.x + (b.width / 2), b.y + (b.height / 2));
        await page.mouse.down();
        await page.waitForTimeout(300);
        try {
            return await composeImage(browser, [await snap(page, await stageColumn(page))]);
        } finally {
            await page.mouse.up();
        }
    }
    if (step.crop === 'board') {
        // The Board menu open, then the result of choosing the simulated board.
        await page.locator(SIM.button).first().click();
        await page.locator(SIM.simulate).first().waitFor({state: 'visible', timeout: 10000});
        const control = await box(page, SIM.control);
        const menu = await snap(page, {x: Math.max(0, control.x - 10), y: 0, width: 340, height: 260});
        await page.locator(SIM.simulate).first().click();
        await page.waitForSelector(SIM.panel, {timeout: 10000});
        await page.mouse.move(2, 2);
        await page.waitForTimeout(500);
        return composeImage(browser, [menu, await snap(page, await stageColumn(page))]);
    }
    if (step.openSpriteLibrary) {
        await page.locator(SEL.spriteAdd).first().click();
        await page.locator(SEL.libraryModal).first().waitFor({state: 'visible', timeout: 30000});
        // An empty library (before the Phase 2 build) has no tiles to wait for.
        await page.locator(SEL.libraryItem).first().waitFor({state: 'visible', timeout: 5000}).catch(() => {
            console.warn('warning: the Choose a Sprite library shows no items');
        });
        if (step.libraryTag !== undefined) {
            // Tag buttons by position (All, then sprite-tags.js order), so every locale works.
            await page.locator(SEL.libraryTag).nth(step.libraryTag).click();
            await page.mouse.move(2, 2);
            await page.waitForTimeout(800);
        }
        await page.mouse.move(2, 2);
        await page.waitForTimeout(1200); // thumbnails
    }

    if (step.crop === 'library') {
        const modal = await box(page, SEL.libraryModal);
        return composeImage(browser, [await snap(page, modal)]);
    }

    if (step.crop === 'stage+sim') {
        return composeImage(browser, [await snap(page, await stageColumn(page))]);
    }
    if (step.crop === 'script' || step.crop === 'script+stage+sim') {
        // Just the script (no palette), with a margin, inside the code area. First move the script
        // clear of the palette (the flyout overlaps the code area).
        const work = await box(page, SEL.blocksWrapper);
        const flyout = await box(page, SEL.flyout);
        const before = await box(page, SEL.topStack);
        const targetX = flyout.x + flyout.width + 30;
        if (before.x < targetX) {
            await page.mouse.move(before.x + 5, before.y + 12);
            await page.mouse.down();
            await page.mouse.move(targetX + 5, before.y + 12, {steps: 8});
            await page.mouse.up();
            await page.mouse.move(2, 2);
            await page.waitForTimeout(400);
        }
        const stack = await box(page, SEL.topStack);
        const margin = 16;
        const x = Math.max(work.x, stack.x - margin);
        const y = Math.max(work.y, stack.y - margin);
        const right = Math.min(work.x + work.width, stack.x + stack.width + margin);
        const bottom = Math.min(work.y + work.height, stack.y + stack.height + margin);
        const parts = [await snap(page, {x, y, width: right - x, height: bottom - y})];
        if (step.crop === 'script+stage+sim') parts.push(await snap(page, await stageColumn(page)));
        return composeImage(browser, parts);
    }

    const code = await box(page, SEL.blocksWrapper);
    const codeRect = {x: code.x, y: code.y, width: Math.min(code.width, 640), height: Math.min(code.height, 520)};
    const parts = [await snap(page, codeRect)];
    if (step.crop === 'code+stage+sim') {
        parts.push(await snap(page, await stageColumn(page)));
    } else if (step.crop === 'code+stage') {
        const stage = await box(page, SEL.stage);
        parts.push(await snap(page, {x: stage.x, y: stage.y, width: stage.width, height: Math.min(stage.height, codeRect.height)}));
    }
    return composeImage(browser, parts);
};

const main = async () => {
    const options = parseArgs(process.argv.slice(2));
    if (!fs.existsSync(path.join(BUILD_DIR, 'index.html'))) {
        fail(`${BUILD_DIR} is missing or has no index.html; build the site first (npm run build)`);
    }
    const playwright = requireFirst(['playwright', '@playwright/test', 'playwright-core']);
    if (!playwright) fail('Playwright is not installed (it should be hoisted into node_modules)');
    const JSZip = requireFirst(['jszip']);
    if (!JSZip) fail('jszip is not installed (it should be hoisted into node_modules)');

    const fixtures = FIXTURE_NAMES.map(name => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8')));
    const lookup = makeLookup();
    fs.mkdirSync(options.out, {recursive: true});

    for (const fixture of fixtures) {
        fixture.sb3s = [];
        for (const step of fixture.steps) {
            if (step.sameBlocksAs !== undefined) {
                const source = fixture.steps.find(other => other.n === step.sameBlocksAs);
                if (!source || !source.rawBlocks) fail(`${fixture.deckId} step ${step.n}: no step ${step.sameBlocksAs} to copy blocks from`);
                step.rawBlocks = source.rawBlocks;
            }
            fixture.sb3s.push(await buildSb3(JSZip, buildProject(fixture, step, lookup)));
        }
    }

    const server = await startServer();
    const baseUrl = `http://127.0.0.1:${server.address().port}/`;
    const browser = await launchBrowser(playwright.chromium);
    const started = Date.now();
    const written = [];
    try {
        for (const fixture of fixtures.filter(f => !options.deck || f.deckId === options.deck)) {
            if (fixture.thumbnail) {
                const costume = lookup.costume(fixture.thumbnail.costume);
                const file = path.join(BUILD_DIR, 'library', `${costume.assetId}.${costume.dataFormat}`);
                if (!fs.existsSync(file)) fail(`thumbnail costume ${fixture.thumbnail.costume} is not in ${path.join(BUILD_DIR, 'library')}`);
                const png = await makeThumbnail(browser, fs.readFileSync(file));
                fs.mkdirSync(options.thumbOut, {recursive: true});
                fs.writeFileSync(path.join(options.thumbOut, `${fixture.deckId}.png`), png);
                written.push({name: `${fixture.deckId}.png`, bytes: png.length});
                console.log(`thumbnail ${fixture.deckId}.png  ${(png.length / 1024).toFixed(1)} KB`);
            }
            for (const locale of options.locales) {
                for (let i = 0; i < fixture.steps.length; i++) {
                    const step = fixture.steps[i];
                    // A fresh page per image: the editor starts clean, with the language of ?locale=.
                    const context = await browser.newContext({viewport: fixture.viewport || VIEWPORT, locale, deviceScaleFactor: 1});
                    const page = await context.newPage();
                    page.on('dialog', dialog => dialog.accept());
                    page.on('pageerror', e => console.warn(`page error: ${e.message}`));
                    await fakePortal(page);
                    try {
                        const query = fixture.board === 'sim' && step.crop !== 'board' ? `?board=sim&locale=${locale}` : `?locale=${locale}`;
                        await page.goto(`${baseUrl}${query}`, {waitUntil: 'load'});
                        await page.waitForSelector('#arc_gate', {state: 'detached', timeout: 60000});
                        await page.waitForSelector(SEL.blocksWrapper, {timeout: 60000});
                        await page.waitForFunction(() => !document.querySelector('[class*="loader_background"]'), null, {timeout: 60000});
                        const png = await takeStep(browser, page, step, fixture, fixture.sb3s[i], locale);
                        const name = `${fixture.deckId}-${step.n}-${step.slug}.${locale}.png`;
                        fs.writeFileSync(path.join(options.out, name), png);
                        written.push({name, bytes: png.length});
                        console.log(`${name}  ${(png.length / 1024).toFixed(1)} KB`);
                        if (png.length > MAX_BYTES) console.warn(`warning: ${name} is over ${MAX_BYTES / 1024} KB`);
                    } catch (e) {
                        await page.screenshot({path: path.join(options.out, `debug-${fixture.deckId}-${locale}-${step.n}.png`)}).catch(() => null);
                        throw e;
                    } finally {
                        await context.close();
                    }
                }
            }
        }
    } finally {
        await browser.close();
        server.close();
    }
    console.log(`${written.length} images in ${((Date.now() - started) / 1000).toFixed(0)} s -> ${options.out}`);
};

main().catch(e => {
    console.error(e);
    process.exit(1);
});
