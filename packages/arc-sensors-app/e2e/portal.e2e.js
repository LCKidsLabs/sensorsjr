/* eslint-disable no-console, no-undef, @stylistic/max-len, arrow-parens */
/**
 * Browser test of the Arrow Circuits sign-in, gate, autosave, share-copy and read-only view.
 *
 * Serves packages/arc-sensors-app/build on a local port and drives Chromium (Playwright). The portal
 * (https://arrowcircuits.com/api/**) is faked with page.route, so nothing leaves the machine.
 *
 *   node e2e/portal.e2e.js                       all cases (build first: npm run build)
 *   ARC_E2E_BASE_URL=https://host node e2e/portal.e2e.js
 *                                                only the signed-out case, against a live site, no interception
 *
 * Prints one line per case; exit code 0 only when every case passes.
 */
const fs = require('fs');
const http = require('http');
const path = require('path');
const childProcess = require('child_process');

const APP_DIR = path.resolve(__dirname, '..');
const BUILD_DIR = path.join(APP_DIR, 'build');
const PORTAL = 'https://arrowcircuits.com';
const VIEWPORT = {width: 1280, height: 800};

const TEACHING_ID = '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d';
const CURRENT_ID = '11111111-2222-4333-8444-555555555555';
const COPY_ID = '66666666-7777-4888-8999-aaaaaaaaaaaa';
const SHARE_TOKEN = 'abcdefghijklmnopqrstuv'; // 22 characters
const BACKDROP_MD5 = '828487a219b08b21fb7e60c049b28d64'; // in the editor's built-in default project cache
const COSTUME_MD5 = '38fc42858ba877b1a2edd5614264cbc7';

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
        if (result.status !== 0) throw new Error('"npx playwright install chromium" failed');
        return chromium.launch(options);
    }
};

// ---------------------------------------------------------------- the fake portal

const costume = (md5, name, x, y) => ({
    assetId: md5, name, md5ext: `${md5}.svg`, dataFormat: 'svg', bitmapResolution: 1, rotationCenterX: x, rotationCenterY: y
});

const smallProject = spriteName => JSON.stringify({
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
            costumes: [costume(BACKDROP_MD5, 'backdrop1', 240, 180)],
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
            name: spriteName,
            variables: {},
            lists: {},
            broadcasts: {},
            blocks: {},
            comments: {},
            currentCostume: 0,
            costumes: [costume(COSTUME_MD5, 'costume1', 48, 50)],
            sounds: [],
            volume: 100,
            layerOrder: 1,
            visible: true,
            x: 0,
            y: 0,
            size: 100,
            direction: 90,
            draggable: false,
            rotationStyle: 'all around'
        }
    ],
    monitors: [],
    extensions: [],
    meta: {semver: '3.0.0', vm: '0.2.0', agent: 'arc-sensors-e2e'}
});

const dto = (id, name, spriteName) => ({
    id,
    name,
    board: null,
    xml: null,
    python: null,
    savedUtc: '2026-01-01T00:00:00Z',
    createdAtUtc: '2026-01-01T00:00:00Z',
    shareToken: null,
    editor: 'sensors',
    projectJson: smallProject(spriteName),
    hasThumbnail: false
});

/**
 * Installs the fake portal on a page. `log` collects {method, path, body} for every API call.
 * @param {object} page Playwright page
 * @param {object} options {signedIn, current: dto|null}
 * @returns {Promise<object[]>} the request log
 */
const fakePortal = async (page, options) => {
    const log = [];
    let version = 0;
    await page.route(`${PORTAL}/api/**`, async route => {
        const request = route.request();
        const origin = request.headers().origin || '*';
        const cors = {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Headers': request.headers()['access-control-request-headers'] || '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
        };
        const json = (status, body) => route.fulfill({
            status, headers: cors, contentType: 'application/json', body: JSON.stringify(body)
        });
        const method = request.method();
        if (method === 'OPTIONS') return route.fulfill({status: 204, headers: cors});
        const url = new URL(request.url());
        const p = url.pathname.replace(/^\/api\/portal/, '');
        log.push({method, path: p, body: request.postData() || ''});
        let m;
        if (method === 'GET' && p === '/me') {
            return json(200, options.signedIn ?
                {authenticated: true, displayName: 'E2E User', roles: ['Member']} :
                {authenticated: false, displayName: null, roles: []});
        }
        if (method === 'GET' && p === '/antiforgery') return json(200, {headerName: 'X-CSRF-TOKEN', requestToken: 'e2e-token'});
        if (method === 'GET' && p === '/projects/current') {
            return options.current ? json(200, options.current) : json(404, {code: 'noCurrentProject'});
        }
        if (method === 'GET' && (m = /^\/teaching\/projects\/([^/]+)$/.exec(p))) {
            return json(200, {id: m[1], name: 'Teaching project', projectJson: smallProject('TeachingSprite'), savedUtc: '2026-01-01T00:00:00Z'});
        }
        if (method === 'GET' && /^\/projects\/assets\//.test(p)) return json(404, {code: 'unknown'});
        if (method === 'GET' && (m = /^\/projects\/([0-9a-f-]{36})$/.exec(p))) {
            return json(200, options.current && options.current.id === m[1] ? options.current : dto(m[1], 'Project', 'Sprite1'));
        }
        if (method === 'POST' && p === '/projects') return json(201, dto(CURRENT_ID, 'Untitled project', 'Sprite1'));
        if (method === 'POST' && (m = /^\/projects\/shared\/([^/]+)\/copy$/.exec(p))) {
            return json(201, dto(COPY_ID, 'Copied project', 'CopiedSprite'));
        }
        if (method === 'POST' && /\/share$/.test(p)) return json(200, {id: CURRENT_ID, shareToken: SHARE_TOKEN});
        if (method === 'PUT' && /^\/projects\/assets\//.test(p)) return json(201, {});
        if (method === 'PUT' && /\/thumbnail$/.test(p)) return route.fulfill({status: 204, headers: cors});
        if (method === 'PUT' && /\/name$/.test(p)) return json(200, {id: CURRENT_ID, name: 'x'});
        if (method === 'PUT' && /^\/projects\/current\//.test(p)) return route.fulfill({status: 204, headers: cors});
        if (method === 'PUT' && /^\/projects\/[0-9a-f-]{36}$/.test(p)) {
            version += 1;
            return json(200, {id: p.split('/').pop(), savedUtc: `2026-01-01T00:00:${String(version).padStart(2, '0')}Z`});
        }
        return json(404, {code: 'unknown'});
    });
    return log;
};

// ---------------------------------------------------------------- helpers

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const waitUntil = async (predicate, timeoutMs, what) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
        if (await predicate()) return;
        await sleep(100);
    }
    throw new Error(`timed out after ${timeoutMs} ms waiting for ${what}`);
};

const assert = (condition, message) => {
    if (!condition) throw new Error(message);
};

const TITLE_INPUT = 'input[class*="project-title-input_title-field"]';
const SPRITE_NAME_INPUT = 'input[class*="sprite-info_sprite-input"]';
const MENU_BAR = '[class*="menu-bar_menu-bar"]';

const open = async (browser, baseUrl, options, hash) => {
    const context = await browser.newContext({viewport: VIEWPORT, locale: 'en', deviceScaleFactor: 1});
    const page = await context.newPage();
    const consoleLog = [];
    page.on('pageerror', e => {
        consoleLog.push(`pageerror: ${e.message}`);
        console.warn(`  page error: ${e.message}`);
    });
    page.on('console', m => {
        if ((m.type() === 'error' || m.type() === 'warning') && !/Translation for|flyoutinflater|AudioContext|willReadFrequently/.test(m.text())) consoleLog.push(`${m.type()}: ${m.text()}`);
    });
    page.on('dialog', d => d.accept());
    const log = options ? await fakePortal(page, options) : [];
    page.diagnostics = async () => {
        let gateTitle = '(no gate)';
        try {
            gateTitle = await page.locator('#arc_gate h2').first().textContent({timeout: 1000});
        } catch (e) {
            // the gate is gone or never rendered
        }
        return [
            `    gate h2: ${gateTitle}`,
            `    console (${consoleLog.length}):`,
            ...consoleLog.slice(0, 30).map(l => `      ${l.slice(0, 400)}`),
            `    portal requests (${log.length}):`,
            ...log.map(r => `      ${r.method} ${r.path}`)
        ].join('\n');
    };
    await page.goto(`${baseUrl}${hash || ''}`, {waitUntil: 'load'});
    return {context, page, log};
};

const withDiagnostics = async (page, fn) => {
    try {
        return await fn();
    } catch (e) {
        e.message = `${e.message}\n${await page.diagnostics()}`;
        throw e;
    }
};

const waitForEditor = (page, projectName) => withDiagnostics(page, () => waitForEditorInner(page, projectName));

const waitForEditorInner = async (page, projectName) => {
    await page.waitForSelector('#arc_gate', {state: 'detached', timeout: 60000});
    await page.waitForSelector(TITLE_INPUT, {timeout: 60000});
    await page.waitForFunction(
        ([selector, name]) => {
            const input = document.querySelector(selector);
            return input && input.value === name;
        },
        [TITLE_INPUT, projectName],
        {timeout: 30000}
    );
};

// ---------------------------------------------------------------- the cases

const checkSignedOutGate = async (page, hash) => {
    await page.waitForSelector('#arc_gate h2', {timeout: 60000});
    await page.waitForFunction(
        () => document.querySelector('#arc_gate h2').textContent === 'Sign in to use the editor',
        null, {timeout: 30000}
    );
    const title = await page.locator('#arc_gate h2').textContent();
    assert(title === 'Sign in to use the editor', `gate title is "${title}"`);
    const hrefs = await page.locator('#arc_gate a').evaluateAll(links => links.map(a => a.href));
    const here = page.url();
    const login = hrefs.find(h => h.startsWith(`${PORTAL}/Portal/Account/Login?returnUrl=`));
    const register = hrefs.find(h => h.startsWith(`${PORTAL}/Portal/Account/Register?returnUrl=`));
    assert(login, `no Sign in link in ${JSON.stringify(hrefs)}`);
    assert(register, `no Create account link in ${JSON.stringify(hrefs)}`);
    assert(login.endsWith(encodeURIComponent(here)), `Sign in link does not carry ${here}: ${login}`);
    if (hash) assert(login.includes(encodeURIComponent(hash)), `Sign in link lacks the encoded hash ${hash}`);
    assert(register.endsWith(encodeURIComponent(here)), `Create account link does not carry ${here}`);
};

const caseSignedOut = async (browser, baseUrl) => {
    const hash = `#view/teaching/${TEACHING_ID}`;
    const {context, page, log} = await open(browser, baseUrl, {signedIn: false, current: null}, hash);
    try {
        await checkSignedOutGate(page, hash);
        assert(!log.some(r => r.method !== 'GET'), 'a signed-out page wrote to the portal');
    } finally {
        await context.close();
    }
};

const caseSignedIn = async (browser, baseUrl) => {
    const current = dto(CURRENT_ID, 'My e2e project', 'E2ESprite');
    const {context, page, log} = await open(browser, baseUrl, {signedIn: true, current});
    try {
        await waitForEditor(page, 'My e2e project');
        assert(log.some(r => r.method === 'GET' && r.path === '/projects/current'), 'projects/current was not read');
        assert(!log.some(r => r.method === 'POST' && r.path === '/projects'), 'a project was created although one is current');
        return {page, log, context};
    } catch (e) {
        await context.close();
        throw e;
    }
};

const caseAutosave = async ({page, log}) => {
    const sprite = page.locator(SPRITE_NAME_INPUT).first();
    await sprite.waitFor({state: 'visible', timeout: 30000});
    await waitUntil(async () => (await sprite.inputValue()) === 'E2ESprite', 30000, 'the sprite name E2ESprite');
    const before = log.length;
    const started = Date.now();
    await sprite.fill('E2ERenamed');
    await sprite.press('Enter');
    let projectPut = -1;
    await waitUntil(() => {
        projectPut = log.findIndex((r, i) => i >= before && r.method === 'PUT' && r.path === `/projects/${CURRENT_ID}`);
        return projectPut >= 0;
    }, 8000, `PUT /projects/${CURRENT_ID}`);
    const seconds = (Date.now() - started) / 1000;
    const assetPuts = log.map((r, i) => ({r, i})).filter(x => x.i >= before && x.r.method === 'PUT' && /^\/projects\/assets\//.test(x.r.path));
    assert(assetPuts.length >= 1, 'no asset PUT before the project PUT');
    assert(assetPuts.every(x => x.i < projectPut), 'an asset PUT came after the project PUT');
    assert(log[projectPut].body.includes('E2ERenamed'), 'the saved project JSON lacks the edit');
    return `${assetPuts.length} asset PUT(s) then the project PUT after ${seconds.toFixed(1)} s`;
};

const caseShareCopy = async (browser, baseUrl) => {
    const {context, page, log} = await open(browser, baseUrl, {signedIn: true, current: dto(CURRENT_ID, 'My e2e project', 'E2ESprite')}, `#${SHARE_TOKEN}`);
    try {
        await waitForEditor(page, 'Copied project');
        assert(
            log.some(r => r.method === 'POST' && r.path === `/projects/shared/${SHARE_TOKEN}/copy`),
            'the copy POST was not made'
        );
        await waitUntil(async () => (await page.evaluate(() => window.location.hash)) === '', 10000, 'an empty location.hash');
    } finally {
        await context.close();
    }
};

const caseReadOnlyView = async (browser, baseUrl) => {
    const {context, page, log} = await open(browser, baseUrl, {signedIn: true, current: dto(CURRENT_ID, 'My e2e project', 'E2ESprite')}, `#view/teaching/${TEACHING_ID}`);
    try {
        await waitUntil(() => log.some(r => r.method === 'GET' && r.path === `/teaching/projects/${TEACHING_ID}`), 60000, 'the teaching GET');
        await withDiagnostics(page, async () => {
            await page.waitForSelector('#arc_gate', {state: 'detached', timeout: 60000});
            await page.waitForSelector('canvas', {timeout: 60000});
        });
        assert((await page.locator(MENU_BAR).count()) === 0, 'the menu bar is shown in a read-only view');
        const mark = log.length;
        await sleep(6000);
        const writes = log.filter(r => r.method !== 'GET');
        assert(writes.length === 0, `read-only view wrote: ${writes.map(r => `${r.method} ${r.path}`).join(', ')}`);
        assert(log.length >= mark, 'log shrank');
    } finally {
        await context.close();
    }
};

const caseSimulatedBoard = async (browser, baseUrl) => {
    const {context, page} = await open(
        browser, baseUrl, {signedIn: true, current: dto(CURRENT_ID, 'My e2e project', 'E2ESprite')}, '?board=sim'
    );
    try {
        await waitForEditor(page, 'My e2e project');
        await withDiagnostics(page, async () => {
            await page.waitForSelector('[data-arc="sim-panel"]', {timeout: 60000});
            await page.waitForFunction(
                () => /simulated/.test(document.querySelector('[data-arc="board-button"]').textContent),
                null, {timeout: 30000}
            );
        });
        const label = await page.locator('[data-arc="board-button"]').textContent();
        assert(/simulated/.test(label), `the Board control reads "${label}"`);
        // Set the simulated temperature to a value the default does not have, then read it through the block.
        const slider = page.locator('[data-arc="sim-temperature"]');
        await slider.evaluate(input => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(input, '31');
            input.dispatchEvent(new Event('input', {bubbles: true}));
            input.dispatchEvent(new Event('change', {bubbles: true}));
        });
        await waitUntil(async () => (await slider.inputValue()) === '31', 5000, 'the temperature slider at 31');
        await withDiagnostics(page, async () => {
            await page.waitForSelector('.blocklyToolboxCategory', {timeout: 60000});
            await page.locator('.blocklyToolboxCategory', {hasText: 'Sensors'}).first().click({timeout: 20000});
            const block = page.locator('.blocklyFlyout .blocklyDraggable', {hasText: 'temperature in'}).first();
            await block.waitFor({timeout: 30000});
            await sleep(1000); // let the flyout finish scrolling
            await block.locator('text').first().click();
            await page.waitForSelector('.valueReportBox', {timeout: 15000});
        });
        let reported = '';
        await waitUntil(async () => {
            reported = ((await page.locator('.valueReportBox').first().textContent()) || '').trim();
            return reported !== '';
        }, 10000, 'a reported value');
        assert(reported === '31', `the temperature block reported "${reported}", expected 31`);
        return `temperature block reported ${reported} C`;
    } finally {
        await context.close();
    }
};

const caseTutorialLink = async (browser, baseUrl) => {
    const {context, page} = await open(
        browser, baseUrl, {signedIn: true, current: dto(CURRENT_ID, 'My e2e project', 'E2ESprite')}, '?tutorial=getStarted'
    );
    try {
        await waitForEditor(page, 'My e2e project');
        await withDiagnostics(page, async () => {
            await page.waitForSelector('[class*="card_step-title"]', {timeout: 60000});
        });
        const title = ((await page.locator('[class*="card_step-title"]').first().textContent()) || '').trim();
        assert(title === 'Drag a move block into the code area', `the first card says "${title}"`);
    } finally {
        await context.close();
    }
};

const caseTrafficLightTutorial = async (browser, baseUrl) => {
    const {context, page} = await open(
        browser, baseUrl, {signedIn: true, current: dto(CURRENT_ID, 'My e2e project', 'E2ESprite')}, '?tutorial=trafficLight'
    );
    try {
        await waitForEditor(page, 'My e2e project');
        await withDiagnostics(page, async () => {
            await page.waitForSelector('[class*="card_step-title"]', {timeout: 60000});
        });
        const title = ((await page.locator('[class*="card_step-title"]').first().textContent()) || '').trim();
        assert(/^Get the parts: a breadboard, a Pico W, an RCWL-1601 distance sensor/.test(title), `the first card says "${title}"`);
        // The parts photo is bundled and loads.
        const image = page.locator('[class*="card_step-image"]').first();
        await waitUntil(() => image.evaluate(img => img.complete && img.naturalWidth > 0), 15000, 'the step 1 photo');
        const width = await image.evaluate(img => img.naturalWidth);
        return `step 1 photo ${width} px wide`;
    } finally {
        await context.close();
    }
};

const caseNewSprites = async (browser, baseUrl) => {
    // Library assets are fetched by a worker at chunks/*.js; a page-relative URL would 404 there (a "?" sprite).
    const current = dto(CURRENT_ID, 'My e2e project', 'E2ESprite');
    const {context, page} = await open(browser, baseUrl, {signedIn: true, current});
    const bad = [];
    page.on('response', r => {
        const u = new URL(r.url());
        if (u.origin === new URL(baseUrl).origin && r.status() >= 400 && /\.(svg|wav|png)$/.test(u.pathname)) bad.push(`${r.status()} ${u.pathname}`);
    });
    try {
        await waitForEditor(page, 'My e2e project');
        const addMenu = '[class*="sprite-selector_add-button"] [class*="action-menu_main-button"]';
        const spriteNames = () => page.evaluate(() => Array.from(document.querySelectorAll('[class*="sprite-selector-item_sprite-name"]')).map(e => e.textContent));
        const pick = async (label, expectedName) => {
            await page.locator(addMenu).first().hover();
            await sleep(500);
            await page.locator(`[class*="action-menu_more-buttons"] button[aria-label="${label}"]`).first().click({force: true});
            await waitUntil(async () => (await spriteNames()).length > 1 && (!expectedName || (await spriteNames()).includes(expectedName)), 15000, `a new sprite from ${label}`);
        };
        await pick('Paint', 'Sprite1');
        await page.locator(addMenu).first().click();
        await page.locator('[class*="library-item_library-item"]').nth(1).click({timeout: 15000});
        await waitUntil(async () => (await spriteNames()).length === 3, 15000, 'the library sprite');
        await sleep(2000);
        assert(bad.length === 0, `asset requests failed: ${bad.join(', ')}`);
        return 'Paint and library sprites load with no 4xx asset requests';
    } finally {
        await context.close();
    }
};

const caseLive = async (browser, baseUrl) => {
    const response = await fetch(baseUrl);
    assert(response.ok, `${baseUrl} answered ${response.status}`);
    const html = await response.text();
    assert(/<div id="app"/.test(html) || /<html/i.test(html), 'the page is not the editor HTML');
    const hash = `#view/teaching/${TEACHING_ID}`;
    const {context, page} = await open(browser, baseUrl, null, hash);
    try {
        await checkSignedOutGate(page, hash);
    } finally {
        await context.close();
    }
};

// ---------------------------------------------------------------- main

const main = async () => {
    const live = process.env.ARC_E2E_BASE_URL;
    const playwright = requireFirst(['playwright', '@playwright/test', 'playwright-core']);
    if (!playwright) throw new Error('Playwright is not installed (it should be hoisted into node_modules)');

    let server = null;
    let baseUrl = live;
    if (!live) {
        if (!fs.existsSync(path.join(BUILD_DIR, 'index.html'))) {
            throw new Error(`${BUILD_DIR} is missing or has no index.html; build the site first (npm run build)`);
        }
        server = await startServer();
        baseUrl = `http://127.0.0.1:${server.address().port}/`;
    }
    const browser = await launchBrowser(playwright.chromium);
    let failures = 0;
    const run = async (name, fn) => {
        const started = Date.now();
        try {
            const note = await fn();
            console.log(`PASS ${name}${note ? ` (${note})` : ''} [${((Date.now() - started) / 1000).toFixed(1)} s]`);
        } catch (e) {
            failures += 1;
            console.log(`FAIL ${name}: ${e && e.message}`);
        }
    };
    try {
        if (live) {
            await run('(a) live site: loads and shows the signed-out gate', () => caseLive(browser, baseUrl));
        } else {
            await run('(a) signed out: gate, Sign in and Create account links', () => caseSignedOut(browser, baseUrl));
            let session = null;
            await run('(b) signed in with a current project: editor opens with its title', async () => {
                session = await caseSignedIn(browser, baseUrl);
            });
            if (session) {
                await run('(c) an edit saves: asset PUTs, then the project PUT, within 8 s', () => caseAutosave(session));
                await session.context.close();
            } else {
                failures += 1;
                console.log('FAIL (c) an edit saves: skipped because (b) failed');
            }
            await run('(d) share token: copy POST, copy opens, hash dropped', () => caseShareCopy(browser, baseUrl));
            await run('(e) read-only view: teaching GET, player mode, no writes', () => caseReadOnlyView(browser, baseUrl));
            await run('(f) simulated board: panel shows, Board says simulated, block reads the slider', () => caseSimulatedBoard(browser, baseUrl));
            await run('(g) tutorial deep link: the getStarted deck opens at step 1', () => caseTutorialLink(browser, baseUrl));
            await run('(h) tutorial deep link: the trafficLight deck opens at step 1 with its photo', () => caseTrafficLightTutorial(browser, baseUrl));
            await run('(i) new sprites: Paint and the library load their assets', () => caseNewSprites(browser, baseUrl));
        }
    } finally {
        await browser.close();
        if (server) server.close();
    }
    console.log(failures ? `${failures} case(s) failed` : 'all cases passed');
    process.exit(failures ? 1 : 0);
};

main().catch(e => {
    console.error(e);
    process.exit(1);
});
