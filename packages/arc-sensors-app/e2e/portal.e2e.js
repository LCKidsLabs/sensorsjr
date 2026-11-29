/* eslint-disable no-console, no-undef, @stylistic/max-len, arrow-parens */
/**
 * Browser test of the Arrow Circuits sign-in, gate, autosave, share-copy and read-only view, the brand
 * lockup, the tutorials pop-out and the standalone tutorial page. ARC_E2E_SCREENSHOT_DIR also saves screenshots.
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

// ---------------------------------------------------------------- brand lockup, tutorials pop-out, standalone page

const crypto = require('crypto');

const SCREENSHOT_DIR = process.env.ARC_E2E_SCREENSHOT_DIR || '';
const shot = async (page, name) => {
    if (!SCREENSHOT_DIR) return;
    fs.mkdirSync(SCREENSHOT_DIR, {recursive: true});
    await page.screenshot({path: path.join(SCREENSHOT_DIR, name)});
};

// sha-256 of the portal's wwwroot/images/logo.svg, which arc-icon.svg must equal byte for byte
const ARC_ICON_SHA256 = 'e16886a016a06e97159ca1235722ca2b6691660a9fe92a080bab7137819d1640';
const BRAND_NAME = 'Arrow Sensors Junior';
const CURRENT = () => dto(CURRENT_ID, 'My e2e project', 'E2ESprite');

const openTutorials = async (browser, baseUrl, query) => {
    const opened = await open(browser, baseUrl, {signedIn: true, current: CURRENT()}, query || '?tutorial=trafficLight');
    await waitForEditor(opened.page, 'My e2e project');
    await opened.page.waitForSelector('[class*="card_step-title"]', {timeout: 60000});
    return opened;
};

const clickNextStep = async page => {
    // the card's right edge can sit past the viewport, so click through the DOM
    await page.getByRole('button', {name: 'Next step'}).evaluate(b => b.click());
};

// Acceptance checks 1 to 3
const caseBrandLockup = async (browser, baseUrl) => {
    const foreign = [];
    const {context, page} = await open(browser, baseUrl, {signedIn: true, current: CURRENT()});
    const origin = new URL(baseUrl).origin;
    page.on('request', r => {
        const u = new URL(r.url());
        if (u.protocol.startsWith('http') && u.origin !== origin && u.origin !== PORTAL) foreign.push(r.url());
    });
    try {
        await waitForEditor(page, 'My e2e project');
        const link = page.getByRole('link', {name: BRAND_NAME, exact: true});
        await link.waitFor({timeout: 30000});

        // 2: colours, icon bytes, same-origin
        const style = await page.evaluate(() => {
            const brand = document.querySelector('#arc_brand');
            const bar = document.querySelector('[class*="menu-bar_menu-bar"]');
            return {
                color: getComputedStyle(brand).color,
                bar: getComputedStyle(bar).backgroundColor,
                src: brand.querySelector('img').getAttribute('src'),
                weight: getComputedStyle(brand).fontWeight,
                size: getComputedStyle(brand).fontSize,
                family: getComputedStyle(brand).fontFamily
            };
        });
        assert(style.color === 'rgb(255, 255, 255)', `brand text colour is ${style.color}`);
        assert(style.bar === 'rgb(133, 92, 214)', `menu bar colour is ${style.bar}`);
        assert(style.size === '20px' && style.weight === '600', `brand font is ${style.size} ${style.weight}`);
        assert(/system-ui/.test(style.family), `brand font stack is ${style.family}`);
        let bytes;
        if (/^data:/.test(style.src)) {
            const comma = style.src.indexOf(',');
            const head = style.src.slice(0, comma);
            const body = style.src.slice(comma + 1);
            bytes = /;base64$/.test(head) ? Buffer.from(body, 'base64') : Buffer.from(decodeURIComponent(body), 'utf8');
        } else {
            assert(new URL(style.src, baseUrl).origin === origin, `icon comes from ${style.src}`);
            bytes = Buffer.from(await (await fetch(new URL(style.src, baseUrl))).arrayBuffer());
        }
        const sha = crypto.createHash('sha256').update(bytes)
            .digest('hex');
        assert(sha === ARC_ICON_SHA256, `arc-icon.svg sha-256 is ${sha}`);
        assert(foreign.length === 0, `requests left the editor's origin: ${foreign.join(', ')}`);

        // 3: link target and title
        const attrs = await link.evaluate(a => ({href: a.getAttribute('href'), title: a.title, resolved: a.href}));
        assert(attrs.href === '/' && attrs.resolved === `${origin}/`, `brand link goes to ${attrs.resolved}`);
        assert(attrs.title === `${BRAND_NAME} home`, `brand title is "${attrs.title}"`);

        // 1: one line at 1280 and 721; text hidden but link kept at 720 and 360
        const measure = () => page.evaluate(() => {
            const rect = selector => document.querySelector(selector).getBoundingClientRect();
            const icon = rect('#arc_brand .arc-brand-icon');
            const text = rect('#arc_brand .arc-brand-text');
            const brand = rect('#arc_brand');
            return {
                icon: {w: icon.width, h: icon.height, right: icon.right, top: icon.top, bottom: icon.bottom},
                text: {w: text.width, h: text.height, left: text.left, top: text.top, bottom: text.bottom},
                brandHeight: brand.height
            };
        });
        const results = [];
        for (const width of [1280, 721, 720, 360]) {
            await page.setViewportSize({width, height: 800});
            await page.waitForTimeout(150);
            const m = await measure();
            assert(m.icon.w === 32 && m.icon.h === 32, `icon is ${m.icon.w}x${m.icon.h} at ${width}`);
            assert(m.brandHeight === 40, `lockup is ${m.brandHeight}px high at ${width}`);
            if (width > 720) {
                assert(m.text.left >= m.icon.right, `text is not beside the icon at ${width}`);
                assert(m.text.top >= m.icon.top - 1 && m.text.bottom <= m.icon.bottom + 1, `text is on another line at ${width}`);
                assert(m.text.w > 50, `text is only ${m.text.w}px wide at ${width}`);
            } else {
                assert(m.text.w <= 1 && m.text.h <= 1, `text is still ${m.text.w}x${m.text.h} at ${width}`);
            }
            assert(await link.isVisible(), `the brand link is not visible at ${width}`);
            await shot(page, `lockup-${width}.png`);
            results.push(`${width}px ${m.text.w > 1 ? 'icon+text' : 'icon only'}`);
        }
        return results.join(', ');
    } finally {
        await context.close();
    }
};

// The brand link is a plain link to the editor home: it never opens About on the way
const caseBrandClick = async (browser, baseUrl) => {
    const {context, page} = await open(browser, baseUrl, {signedIn: true, current: CURRENT()});
    try {
        await waitForEditor(page, 'My e2e project');
        await page.getByRole('link', {name: BRAND_NAME, exact: true}).waitFor({timeout: 30000});
        await page.evaluate(() => {
            window.__arcStillHere = true;
            window.sessionStorage.removeItem('arcAboutSeen');
            new MutationObserver(() => {
                if (document.querySelector('.arc-about-dialog')) window.sessionStorage.setItem('arcAboutSeen', '1');
            }).observe(document.body, {childList: true, subtree: true});
        });
        await page.locator('#arc_brand').click();
        await page.waitForFunction(() => window.__arcStillHere === undefined, null, {timeout: 30000});
        await page.waitForLoadState('load');
        assert(new URL(page.url()).pathname === '/', `brand click landed on ${page.url()}`);
        assert(await page.locator('.arc-about-dialog').count() === 0, 'About opened after the brand click');
        assert(await page.evaluate(() => window.sessionStorage.getItem('arcAboutSeen')) === null, 'About appeared during the brand click');
        return 'brand click goes to / with no About dialog';
    } finally {
        await context.close();
    }
};

// Acceptance checks 4 and 5
const casePopout = async (browser, baseUrl) => {
    const {context, page} = await openTutorials(browser, baseUrl);
    try {
        await clickNextStep(page);
        await clickNextStep(page); // step 3 of the trafficLight deck
        const button = page.getByRole('button', {name: 'Open in a new window', exact: true});
        await button.waitFor({timeout: 10000});

        // 4: header position, inline svg, accessible name, keyboard
        const shape = await button.evaluate(b => ({
            id: b.id,
            title: b.title,
            type: b.type,
            svgs: b.querySelectorAll('svg[viewBox="0 0 16 16"]').length,
            paths: b.querySelectorAll('svg path[fill-rule="evenodd"]').length,
            images: b.querySelectorAll('img').length,
            hiddenText: b.querySelector('span').textContent,
            nextText: b.nextElementSibling.textContent,
            inHeader: Boolean(b.closest('[class*="card_header-buttons"]'))
        }));
        assert(shape.id === 'arc_tut_popout' && shape.type === 'button', `button is ${shape.id} type ${shape.type}`);
        assert(shape.title === 'Open in a new window' && shape.hiddenText === 'Open in a new window', 'label text differs');
        assert(shape.svgs === 1 && shape.paths === 2 && shape.images === 0, `icon is not the inline svg: ${JSON.stringify(shape)}`);
        assert(shape.inHeader && /Shrink/.test(shape.nextText), 'button is not left of Shrink in the panel header');
        await shot(page, 'popout-button.png');

        // 5: click (by keyboard) opens the named popup on the same deck and step; the panel closes
        await button.focus();
        const popupPromise = page.waitForEvent('popup', {timeout: 15000});
        await page.keyboard.press('Enter');
        const popup = await popupPromise;
        await popup.waitForLoadState('domcontentloaded');
        const url = new URL(popup.url());
        assert(url.pathname === '/tutorial.html', `popup path is ${url.pathname}`);
        assert(url.search === '?deck=trafficLight&step=3&lang=en', `popup query is ${url.search}`);
        const info = await popup.evaluate(() => ({name: window.name, w: window.innerWidth, h: window.innerHeight}));
        assert(info.name === 'arc-tutorials', `window name is "${info.name}"`);
        assert(Math.abs(info.w - 520) <= 20 && Math.abs(info.h - 760) <= 120, `popup is ${info.w}x${info.h}`);
        await page.waitForSelector('[class*="card_step-title"]', {state: 'detached', timeout: 10000});
        await popup.waitForSelector('#tut-count');
        const count = await popup.locator('#tut-count').textContent();
        assert(count === 'Step 3 of 14', `popup says "${count}"`);
        await shot(popup, 'popout-window.png');

        // a second click reuses the named window and moves it to the new step
        await page.getByText('Tutorials', {exact: true}).first()
            .click();
        await page.getByText('Traffic Light with a Distance Sensor').first()
            .click();
        await page.waitForSelector('[class*="card_step-title"]', {timeout: 30000});
        await clickNextStep(page);
        const pagesBefore = context.pages().length;
        await page.getByRole('button', {name: 'Open in a new window', exact: true}).click();
        await waitUntil(async () => popup.url().includes('step=2'), 15000, 'the popup moving to step 2');
        await page.waitForSelector('[class*="card_step-title"]', {state: 'detached', timeout: 10000});
        assert(context.pages().length === pagesBefore, `a second window opened (${pagesBefore} -> ${context.pages().length})`);
        return `popup ${info.w}x${info.h}, reused for step 2`;
    } finally {
        await context.close();
    }
};

// Acceptance check 6
const casePopoutFallbacks = async (browser, baseUrl) => {
    const {context, page} = await openTutorials(browser, baseUrl);
    try {
        await page.evaluate(() => {
            window.__calls = [];
            window.__clicks = [];
            window.__results = [];
            window.open = (...args) => {
                window.__calls.push(args);
                return window.__results.shift() || null;
            };
            HTMLAnchorElement.prototype.click = function () {
                window.__clicks.push({href: this.href, target: this.target, rel: this.rel});
            };
        });
        const button = page.getByRole('button', {name: 'Open in a new window', exact: true});
        const state = () => page.evaluate(() => ({
            calls: window.__calls.length,
            clicks: window.__clicks.slice(),
            names: window.__calls.map(c => c[1])
        }));

        // nothing opens: popup, then tab, then the synthetic link; the panel stays
        await button.click();
        let s = await state();
        assert(s.calls === 2 && s.names[0] === 'arc-tutorials' && s.names[1] === '_blank', `window.open calls: ${JSON.stringify(s.names)}`);
        assert(s.clicks.length === 1 && s.clicks[0].target === '_blank' &&
            /\/tutorial\.html\?deck=trafficLight&step=1&lang=en$/.test(s.clicks[0].href), `synthetic link: ${JSON.stringify(s.clicks)}`);
        assert(s.clicks[0].rel === 'noopener', `link rel is "${s.clicks[0].rel}"`);
        assert(await page.locator('[class*="card_step-title"]').count() === 1, 'the panel closed although nothing opened');
        assert(await page.evaluate(() => !document.querySelector('a[target="_blank"]')), 'the synthetic link was left in the page');

        // the popup is blocked but a new tab opens: no synthetic link, and the panel closes
        await page.evaluate(() => {
            window.__calls = [];
            window.__clicks = [];
            window.__results = [null, {}];
        });
        await button.click();
        s = await state();
        assert(s.calls === 2 && s.clicks.length === 0, `tab fallback: ${JSON.stringify(s)}`);
        await page.waitForSelector('[class*="card_step-title"]', {state: 'detached', timeout: 10000});
        return 'popup, then tab, then link; panel closes only when a window opened';
    } finally {
        await context.close();
    }
};

const openStandalonePage = async (browser, baseUrl, search) => {
    const context = await browser.newContext({viewport: {width: 1000, height: 800}, locale: 'en', deviceScaleFactor: 1});
    const page = await context.newPage();
    const requests = [];
    const errors = [];
    page.on('request', r => requests.push(r.url()));
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`${baseUrl}tutorial.html${search}`, {waitUntil: 'load'});
    return {context, page, requests, errors};
};

// Acceptance check 7
const caseStandalonePage = async (browser, baseUrl) => {
    const {context, page, requests, errors} = await openStandalonePage(browser, baseUrl, '?deck=trafficLight&step=3&lang=es');
    try {
        await page.waitForSelector('#tut-count');
        assert(errors.length === 0, `page errors: ${errors.join('; ')}`);
        assert(await page.locator('#app').count() === 0, 'the editor mount point is on the page');
        assert(!requests.some(u => /scratch-gui-standalone|\/chunks\/app\./.test(u)), 'editor code was requested');
        assert(!requests.some(u => u.includes('arrowcircuits.com')), 'the page called the portal');
        assert(await page.locator('#tut-count').textContent() === 'Paso 3 de 14', 'Spanish step count is wrong');
        const title = await page.title();
        assert(/ - Arrow Sensors Junior$/.test(title), `title is "${title}"`);
        assert(await page.locator('header a#arc_brand').getAttribute('href') === '/', 'lockup does not link to /');
        const imageOk = await page.locator('#tut-image').evaluate(img => img.complete && img.naturalWidth > 0);
        assert(imageOk, 'the step image did not load');
        await shot(page, 'tutorial-page.png');

        // reload and a bookmark (a fresh page on the same URL) keep deck, step and language
        await page.reload();
        await page.waitForSelector('#tut-count');
        assert(await page.locator('#tut-count').textContent() === 'Paso 3 de 14', 'reload lost the step or language');
        const copy = await context.newPage();
        await copy.goto(page.url());
        await copy.waitForSelector('#tut-count');
        assert(await copy.locator('#tut-count').textContent() === 'Paso 3 de 14', 'bookmark lost the step or language');
        await copy.close();

        // clamping
        await page.goto(`${baseUrl}tutorial.html?deck=trafficLight&step=999&lang=en`);
        await page.waitForSelector('#tut-count');
        assert(await page.locator('#tut-count').textContent() === 'Step 14 of 14', 'step=999 is not the last step');
        assert(page.url().includes('step=14'), `url after clamping is ${page.url()}`);
        await page.goto(`${baseUrl}tutorial.html?deck=trafficLight&step=0&lang=en`);
        await page.waitForSelector('#tut-count');
        assert(await page.locator('#tut-count').textContent() === 'Step 1 of 14', 'step=0 is not step 1');

        // an unknown deck shows the picker
        await page.goto(`${baseUrl}tutorial.html?deck=nope`);
        await page.waitForSelector('.picker a');
        const links = await page.locator('.picker a').evaluateAll(as => as.map(a => a.getAttribute('href').split('&')[0]));
        const expected = ['?deck=getStarted', '?deck=sensorsIntro', '?deck=buttonGame', '?deck=trafficLight'];
        assert(JSON.stringify(links) === JSON.stringify(expected), `picker links: ${links}`);
        assert(await page.locator('#tut-nav').count() === 0, 'the picker shows step navigation');
        return 'direct open, reload, bookmark, clamp to 14 and 1, picker lists 4 decks';
    } finally {
        await context.close();
    }
};

// Acceptance check 8
const caseStandaloneNavigation = async (browser, baseUrl) => {
    const {context, page} = await openStandalonePage(browser, baseUrl, '?deck=getStarted');
    try {
        await page.waitForSelector('#tut-count');
        const count = () => page.locator('#tut-count').textContent();
        const historyLength = () => page.evaluate(() => window.history.length);
        const before = await historyLength();
        assert(await page.locator('#tut-prev').isDisabled(), 'Previous is enabled on step 1');
        assert(await page.locator('#tut-next').isEnabled(), 'Next is disabled on step 1');
        assert(await page.locator('#tut-count').getAttribute('aria-live') === 'polite', 'count is not aria-live');

        await page.locator('#tut-next').click();
        assert(await count() === 'Step 2 of 5' && page.url().includes('step=2'), `next gave "${await count()}" ${page.url()}`);
        await page.keyboard.press('ArrowRight');
        assert(await count() === 'Step 3 of 5' && page.url().includes('step=3'), 'ArrowRight did not move on');
        await page.keyboard.press('ArrowLeft');
        assert(await count() === 'Step 2 of 5', 'ArrowLeft did not move back');
        await page.locator('#tut-prev').click();
        assert(await count() === 'Step 1 of 5' && await page.locator('#tut-prev').isDisabled(), 'Previous did not return to step 1');
        await page.keyboard.press('ArrowLeft');
        assert(await count() === 'Step 1 of 5', 'ArrowLeft went below step 1');
        for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
        assert(await count() === 'Step 5 of 5', 'ArrowRight did not stop at the last step');
        assert(await page.locator('#tut-next').isDisabled() && await page.locator('#tut-prev').isEnabled(), 'buttons are wrong on the last step');
        assert(page.url().endsWith('?deck=getStarted&step=5&lang=en'), `url is ${page.url()}`);
        const after = await historyLength();
        assert(after === before, `history.length changed from ${before} to ${after}`);
        const text = await page.locator('#tut-text').textContent();
        assert(text === 'Make the spaceman wave', `step 5 text is "${text}"`);
        return `history.length stayed ${after}`;
    } finally {
        await context.close();
    }
};

// The language picker on the standalone page, and the lockup text at a phone-ish width
const caseStandaloneLanguage = async (browser, baseUrl) => {
    const {context, page} = await openStandalonePage(browser, baseUrl, '?deck=getStarted&step=2&lang=fr');
    try {
        await page.waitForSelector('#tut-count');
        const select = page.locator('#tut-lang');
        const options = await select.locator('option').allTextContents();
        assert(JSON.stringify(options) === JSON.stringify(['English', 'Español', 'Français', 'Русский']), `language options: ${options}`);
        assert(await select.inputValue() === 'fr', 'the picker does not show the ?lang language');
        assert(await select.getAttribute('aria-label') === 'Langue', 'the picker has no French label');
        assert(await page.locator('#tut-nav').getAttribute('aria-label') === 'Étapes du tutoriel', 'step nav has no French label');
        assert(await page.locator('#tut-count').textContent() === 'Étape 2 sur 5', 'French count is wrong');
        await select.selectOption('ru');
        assert(await page.locator('#tut-count').textContent() === 'Шаг 2 из 5', 'changing the language did not re-render');
        assert(page.url().endsWith('?deck=getStarted&step=2&lang=ru'), `url is ${page.url()}`);
        assert(await page.evaluate(() => document.documentElement.lang) === 'ru', 'html lang did not follow');
        assert(await select.evaluate(s => document.activeElement === s), 'focus left the language picker');
        await page.emulateMedia({media: 'print'});
        assert(!await select.isVisible(), 'the language picker shows in print');
        await page.emulateMedia({media: 'screen'});

        // 520 px wide: the lockup text stays; 360 px: it collapses
        await page.setViewportSize({width: 520, height: 760});
        assert(await page.locator('#arc_brand .arc-brand-text').evaluate(t => t.getBoundingClientRect().width > 50), 'lockup text is hidden at 520');
        await page.setViewportSize({width: 360, height: 760});
        assert(await page.locator('#arc_brand .arc-brand-text').evaluate(t => t.getBoundingClientRect().width <= 1), 'lockup text shows at 360');

        // no ?lang: the browser language, when it is one of the four
        const spanish = await browser.newContext({locale: 'es-MX'});
        const spage = await spanish.newPage();
        await spage.goto(`${baseUrl}tutorial.html?deck=getStarted`);
        await spage.waitForSelector('#tut-count');
        assert(await spage.locator('#tut-count').textContent() === 'Paso 1 de 5', 'es-MX browser did not give Spanish');
        assert(spage.url().endsWith('lang=es'), `url is ${spage.url()}`);
        await spanish.close();
        return 'options, ?lang default, re-render, replaceState, print, 520/360 lockup, navigator default';
    } finally {
        await context.close();
    }
};

// Acceptance check 9
const caseStandalonePrint = async (browser, baseUrl) => {
    const {context, page} = await openStandalonePage(browser, baseUrl, '?deck=getStarted&step=2');
    try {
        await page.waitForSelector('#tut-count');
        const screenVisible = await page.locator('.tut-step').evaluateAll(s => s.filter(x => x.offsetParent !== null).length);
        assert(screenVisible === 1, `${screenVisible} steps show on screen`);
        await page.emulateMedia({media: 'print'});
        const state = await page.evaluate(() => {
            const shown = selector => {
                const node = document.querySelector(selector);
                return Boolean(node) && getComputedStyle(node).display !== 'none' && node.getBoundingClientRect().height > 0;
            };
            return {
                lockup: shown('#arc_brand'),
                title: shown('#tut-title'),
                steps: Array.from(document.querySelectorAll('.tut-step'))
                    .map(s => getComputedStyle(s).display !== 'none' && s.getBoundingClientRect().height > 0),
                nav: shown('#tut-nav'),
                buttons: Array.from(document.querySelectorAll('button')).filter(b => b.getBoundingClientRect().height > 0).length,
                bodyColor: getComputedStyle(document.body).color
            };
        });
        assert(state.lockup && state.title, `lockup ${state.lockup} title ${state.title} in print`);
        assert(state.steps.length === 5 && state.steps.every(Boolean), `steps in print: ${JSON.stringify(state.steps)}`);
        assert(!state.nav && state.buttons === 0, `nav ${state.nav}, ${state.buttons} buttons show in print`);
        assert(state.bodyColor === 'rgb(0, 0, 0)', `print text colour is ${state.bodyColor}`);
        await shot(page, 'tutorial-page-print.png');
        return 'lockup, title and 5 steps shown; nav and buttons hidden';
    } finally {
        await context.close();
    }
};

// No "Translation for ... is missing" warnings from the Sensors blocks
const caseNoMissingTranslations = async (browser, baseUrl) => {
    const missing = [];
    const context = await browser.newContext({viewport: VIEWPORT, locale: 'en'});
    const page = await context.newPage();
    page.on('console', m => {
        if (/Translation for "arcSensors\./.test(m.text())) missing.push(m.text());
    });
    await fakePortal(page, {signedIn: true, current: CURRENT()});
    try {
        await page.goto(baseUrl, {waitUntil: 'load'});
        await waitForEditor(page, 'My e2e project');
        await page.waitForTimeout(1500);
        assert(missing.length === 0, `${missing.length} missing-translation warnings, first: ${missing[0]}`);
        return 'no arcSensors.* warnings';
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
            await run('(j) brand lockup: icon and text, colours, icon bytes, link, narrow collapse', () => caseBrandLockup(browser, baseUrl));
            await run('(j2) brand click: plain link to /, no About dialog', () => caseBrandClick(browser, baseUrl));
            await run('(k) tutorials pop-out: button, popup on the same deck and step, panel closes, window reused', () => casePopout(browser, baseUrl));
            await run('(l) pop-out fallbacks: new tab, synthetic link, panel stays when nothing opens', () => casePopoutFallbacks(browser, baseUrl));
            await run('(m) standalone page: direct open, reload, bookmark, clamping, picker', () => caseStandalonePage(browser, baseUrl));
            await run('(n) standalone page: buttons, arrow keys, replaceState, end disabling', () => caseStandaloneNavigation(browser, baseUrl));
            await run('(n2) standalone page: language picker, navigator default, 520 px lockup', () => caseStandaloneLanguage(browser, baseUrl));
            await run('(o) standalone page in print: all steps, lockup and title, no nav', () => caseStandalonePrint(browser, baseUrl));
            await run('(p) no missing-translation warnings from the Sensors blocks', () => caseNoMissingTranslations(browser, baseUrl));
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
