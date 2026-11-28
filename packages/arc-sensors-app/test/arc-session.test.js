const {createProjectSession} = require('../src/portal/project-session');
const {createThumbnailer} = require('../src/portal/thumbnail');

const GUID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const TOKEN = 'abcdefghijklmnopqrstuv';
const PROJECT_JSON = '{"targets":[{"costumes":[{"md5ext":"aaa.svg"}],"sounds":[]}]}';

const parseHash = hash => {
    if (new RegExp(`^#${'[A-Za-z0-9_-]{22}'}$`).test(hash)) return {type: 'share', token: hash.slice(1)};
    const m = /^#view\/(teaching|family|handin)\/([0-9a-f-]{36})$/i.exec(hash);
    if (m) return {type: 'view', kind: m[1], id: m[2]};
    return {type: 'none'};
};

const dto = (extra = {}) => Object.assign(
    {id: 'p1', name: 'My robot', savedUtc: 's1', shareToken: null, projectJson: PROJECT_JSON}, extra
);

const t = (key, vars) => (vars ? `${key}|${JSON.stringify(vars)}` : key);
const friendlyError = err => `friendly:${err && (err.code || err.status)}`;

const make = ({status = 'signedIn', hash = '', current, copy, view} = {}) => {
    const calls = [];
    const client = {
        status,
        listeners: [],
        onChange (cb) { this.listeners.push(cb); },
        refresh: jest.fn(async () => {}),
        assets: {put: jest.fn(async () => ({})), url: (id, ext) => `asset/${id}.${ext}`},
        views: {
            get: jest.fn(view || (async () => ({id: GUID, name: 'Viewed', projectJson: PROJECT_JSON}))),
            assetUrl: (kind, id, md5, ext) => `view/${kind}/${id}/${md5}.${ext}`
        },
        projects: {
            current: jest.fn(current || (async () => dto())),
            create: jest.fn(async body => dto({id: 'new1', name: body.name, projectJson: body.projectJson})),
            copyShared: jest.fn(copy || (async () => dto({id: 'copy1', name: 'Copied'}))),
            get: jest.fn(async id => dto({id})),
            save: jest.fn(async () => ({savedUtc: 's2'})),
            rename: jest.fn(async () => ({})),
            setCurrent: jest.fn(async () => {}),
            putThumbnail: jest.fn(async () => {})
        }
    };
    const gate = {
        show: jest.fn(m => calls.push(`gate:${m}`)),
        hide: jest.fn(() => calls.push('gate:hide')),
        release: jest.fn(() => calls.push('gate:release')),
        mode: () => null,
        isReleased: () => false
    };
    const handlers = {};
    const editor = {
        loadProjectJson: jest.fn(async () => {}),
        loadDefault: jest.fn(async () => {}),
        getDefaultProjectJson: () => '{"default":true}',
        setTitle: jest.fn(),
        onTitleChange: cb => { handlers.title = cb; },
        onProjectChanged: cb => { handlers.changed = cb; },
        setReadOnly: jest.fn(),
        setAssetResolver: jest.fn(),
        getProjectJson: () => PROJECT_JSON,
        getAssets: () => [{assetId: 'aaa', dataFormat: 'svg', data: new Uint8Array(1)}],
        requestSnapshot: jest.fn()
    };
    const dialogs = {
        showNotice: jest.fn(), showStaleBar: jest.fn(), hideStaleBar: jest.fn(),
        showReadOnlyBanner: jest.fn(), hideReadOnlyBanner: jest.fn(),
        openProjectPicker: jest.fn(), openShareDialog: jest.fn()
    };
    const location = {hash, pathname: '/', search: '', origin: 'https://sensors.example'};
    const history = {};
    const dropHash = jest.fn((h, l) => { l.hash = ''; });
    const session = createProjectSession({
        client, gate, t, friendlyError, parseHash, dropHash, location, history, editor, dialogs,
        document: {visibilityState: 'visible', addEventListener () {}, removeEventListener () {}},
        window: {addEventListener () {}, removeEventListener () {}}
    });
    return {session, client, gate, editor, dialogs, dropHash, handlers, calls, location};
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('session start', () => {
    test('signed out: the gate shows signedOut and nothing loads', async () => {
        const {session, gate, client, editor} = make({status: 'signedOut'});
        await session.start();
        expect(gate.show).toHaveBeenCalledWith('signedOut');
        expect(client.projects.current).not.toHaveBeenCalled();
        expect(editor.loadProjectJson).not.toHaveBeenCalled();
        expect(gate.release).not.toHaveBeenCalled();
    });

    test('unreachable shows the gate; later signedIn continues', async () => {
        const {session, gate, client, editor} = make({status: 'unreachable'});
        await session.start();
        expect(gate.show).toHaveBeenCalledWith('unreachable');
        client.status = 'signedIn';
        client.listeners.forEach(cb => cb());
        await jest.advanceTimersByTimeAsync(0);
        expect(editor.loadProjectJson).toHaveBeenCalledWith('p1', PROJECT_JSON);
        expect(gate.release).toHaveBeenCalledTimes(1);
    });

    test('current project: loads it, sets title, releases the gate', async () => {
        const {session, gate, editor, calls} = make();
        await session.start();
        expect(calls.slice(0, 2)).toEqual(['gate:loading', 'gate:release']);
        expect(editor.loadProjectJson).toHaveBeenCalledWith('p1', PROJECT_JSON);
        expect(editor.setTitle).toHaveBeenCalledWith('My robot');
        expect(editor.setAssetResolver).toHaveBeenCalled();
        expect(gate.release).toHaveBeenCalledTimes(1);
        expect(session.getProject()).toEqual({id: 'p1', name: 'My robot', savedUtc: 's1', shareToken: null});
    });

    test('no current project: creates one from the default project', async () => {
        const {session, client, editor} = make({
            current: async () => { throw {status: 404, code: 'noCurrentProject'}; }
        });
        await session.start();
        expect(client.projects.create).toHaveBeenCalledWith({
            name: 'arcPortal.project.untitled', projectJson: '{"default":true}'
        });
        expect(editor.loadProjectJson).toHaveBeenCalledWith('new1', '{"default":true}');
    });

    test('blank projectJson loads the default project and saves it once', async () => {
        const {session, client, editor} = make({current: async () => dto({projectJson: ''})});
        await session.start();
        expect(editor.loadDefault).toHaveBeenCalled();
        expect(editor.loadProjectJson).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(4000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        session.dispose();
    });

    test('403 on current shows the forbidden gate', async () => {
        const {session, gate} = make({current: async () => { throw {status: 403}; }});
        await session.start();
        expect(gate.show).toHaveBeenCalledWith('forbidden');
        expect(gate.release).not.toHaveBeenCalled();
    });

    test('share link: copies, loads the copy, drops the hash', async () => {
        const {session, client, editor, dropHash, dialogs} = make({hash: `#${TOKEN}`});
        await session.start();
        expect(client.projects.copyShared).toHaveBeenCalledWith(TOKEN);
        expect(client.projects.current).not.toHaveBeenCalled();
        expect(editor.loadProjectJson).toHaveBeenCalledWith('copy1', PROJECT_JSON);
        expect(dropHash).toHaveBeenCalledTimes(1);
        expect(dialogs.showNotice).toHaveBeenCalledWith('arcPortal.copy.opened|{"name":"Copied"}', 'info', expect.anything());
    });

    test('shareNotFound: friendly message, then resumes the current project', async () => {
        const {session, client, editor, dialogs, gate} = make({
            hash: `#${TOKEN}`,
            copy: async () => { throw {status: 404, code: 'shareNotFound'}; }
        });
        await session.start();
        expect(dialogs.showNotice).toHaveBeenCalledWith('friendly:shareNotFound', 'error', expect.anything());
        expect(client.projects.current).toHaveBeenCalled();
        expect(editor.loadProjectJson).toHaveBeenCalledWith('p1', PROJECT_JSON);
        expect(gate.release).toHaveBeenCalledTimes(1);
    });

    test('view: read-only, resolver uses the view URLs, no autosave, no current change', async () => {
        const {session, client, editor, dialogs, gate} = make({hash: `#view/teaching/${GUID}`});
        await session.start();
        expect(client.views.get).toHaveBeenCalledWith('teaching', GUID);
        expect(editor.setReadOnly).toHaveBeenCalledWith(true);
        const resolver = editor.setAssetResolver.mock.calls[0][0];
        expect(resolver('aaa', 'SVG')).toBe(`view/teaching/${GUID}/aaa.svg`);
        expect(dialogs.showReadOnlyBanner).toHaveBeenCalledWith('Viewed', t, expect.anything());
        expect(gate.release).toHaveBeenCalledTimes(1);
        expect(client.projects.current).not.toHaveBeenCalled();
        expect(client.projects.setCurrent).not.toHaveBeenCalled();
        expect(session.isReadOnly()).toBe(true);
        await jest.advanceTimersByTimeAsync(60000);
        expect(client.projects.save).not.toHaveBeenCalled();
        expect(client.projects.rename).not.toHaveBeenCalled();
    });

    test('view: 403 and 404 show viewDenied and keep the gate up', async () => {
        for (const status of [403, 404]) {
            const {session, gate} = make({
                hash: `#view/family/${GUID}`, view: async () => { throw {status}; }
            });
            await session.start();
            expect(gate.show).toHaveBeenCalledWith('viewDenied');
            expect(gate.release).not.toHaveBeenCalled();
        }
    });
});

describe('session editing', () => {
    test('a project change autosaves after 4 s; assets go first', async () => {
        const {session, client, handlers} = make();
        await session.start();
        handlers.changed();
        await jest.advanceTimersByTimeAsync(4000);
        expect(client.assets.put).toHaveBeenCalledWith('aaa', 'svg', expect.any(Uint8Array));
        expect(client.projects.save).toHaveBeenCalledWith(
            'p1', {projectJson: PROJECT_JSON, savedUtc: 's1', force: false}, {keepalive: false}
        );
        session.dispose();
    });

    test('read-only view ignores change events', async () => {
        const {session, client, handlers} = make({hash: `#view/handin/${GUID}`});
        await session.start();
        handlers.changed();
        handlers.title('Other');
        await jest.advanceTimersByTimeAsync(10000);
        expect(client.projects.save).not.toHaveBeenCalled();
        expect(client.projects.rename).not.toHaveBeenCalled();
    });

    test('rename: debounced 1 s, trimmed, capped at 120, blank ignored, same name ignored', async () => {
        const {session, client, handlers} = make();
        await session.start();
        handlers.title('   ');
        handlers.title('My robot'); // unchanged
        await jest.advanceTimersByTimeAsync(2000);
        expect(client.projects.rename).not.toHaveBeenCalled();
        handlers.title('  A');
        handlers.title(`  ${'x'.repeat(200)}  `);
        await jest.advanceTimersByTimeAsync(999);
        expect(client.projects.rename).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(2);
        expect(client.projects.rename).toHaveBeenCalledTimes(1);
        expect(client.projects.rename).toHaveBeenCalledWith('p1', 'x'.repeat(120));
        session.dispose();
    });

    test('New: flushes, creates, loads', async () => {
        const {session, client, editor, handlers} = make();
        await session.start();
        handlers.changed();
        await session.newProject();
        expect(client.projects.save).toHaveBeenCalledTimes(1); // the flush
        expect(client.projects.create).toHaveBeenCalledTimes(1);
        expect(editor.loadProjectJson).toHaveBeenLastCalledWith('new1', '{"default":true}');
        expect(session.getProject().id).toBe('new1');
        session.dispose();
    });

    test('Open: picker pick flushes, sets current, gets and loads', async () => {
        const {session, client, editor, dialogs} = make();
        await session.start();
        session.open();
        const {onPick} = dialogs.openProjectPicker.mock.calls[0][0];
        await onPick({id: 'p2'});
        expect(client.projects.setCurrent).toHaveBeenCalledWith('p2');
        expect(client.projects.get).toHaveBeenCalledWith('p2');
        expect(editor.loadProjectJson).toHaveBeenLastCalledWith('p2', PROJECT_JSON);
        // picking the open project does nothing
        client.projects.get.mockClear();
        await onPick({id: 'p2'});
        expect(client.projects.get).not.toHaveBeenCalled();
        session.dispose();
    });

    test('stale 409 shows the bar; Keep mine saves with force', async () => {
        const {session, client, handlers, dialogs} = make();
        client.projects.save.mockRejectedValueOnce({status: 409, code: 'projectStale'});
        await session.start();
        handlers.changed();
        await jest.advanceTimersByTimeAsync(4000);
        expect(dialogs.showStaleBar).toHaveBeenCalledTimes(1);
        await dialogs.showStaleBar.mock.calls[0][0].onKeepMine();
        await jest.advanceTimersByTimeAsync(0);
        expect(client.projects.save.mock.calls[1][1].force).toBe(true);
        session.dispose();
    });

    test('401 while open shows expired; signed in again hides it and saves', async () => {
        const {session, client, gate, handlers} = make();
        client.projects.save.mockRejectedValueOnce({status: 401});
        await session.start();
        handlers.changed();
        await jest.advanceTimersByTimeAsync(4000);
        expect(gate.show).toHaveBeenCalledWith('expired');
        await session.refresh(); // still signed in per the fake: recovery
        expect(gate.hide).toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(0);
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        session.dispose();
    });

    test('a refresh that reports signedOut shows expired', async () => {
        const {session, client, gate} = make();
        await session.start();
        client.status = 'signedOut';
        await session.refresh();
        expect(gate.show).toHaveBeenCalledWith('expired');
        session.dispose();
    });

    test('share opens the dialog with the project and editor url', async () => {
        const {session, dialogs} = make();
        await session.start();
        await session.share();
        const opts = dialogs.openShareDialog.mock.calls[0][0];
        expect(opts.editorUrl).toBe('https://sensors.example/');
        expect(opts.project.id).toBe('p1');
        opts.onChange('tok');
        expect(session.getProject().shareToken).toBe('tok');
        session.dispose();
    });
});

describe('thumbnailer', () => {
    const uri = bytes => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`;

    test('uploads once per 60 s and halves oversized snapshots', async () => {
        let now = 0;
        const client = {projects: {putThumbnail: jest.fn(async () => {})}};
        const big = new Uint8Array(300 * 1024);
        let snapshot = uri(big);
        const scaleDown = jest.fn(async () => uri(new Uint8Array(10)));
        const thumb = createThumbnailer({
            client, now: () => now, scaleDown,
            requestSnapshot: cb => cb(snapshot)
        });
        expect(await thumb.maybeUpload('p1')).toBe(true);
        expect(scaleDown).toHaveBeenCalledTimes(1);
        expect(client.projects.putThumbnail.mock.calls[0][1].length).toBe(10);
        now = 59000;
        expect(await thumb.maybeUpload('p1')).toBe(false);
        now = 61000;
        snapshot = uri(new Uint8Array(5));
        expect(await thumb.maybeUpload('p1')).toBe(true);
        expect(client.projects.putThumbnail).toHaveBeenCalledTimes(2);
    });

    test('failures are logged, never thrown', async () => {
        const log = jest.fn();
        const thumb = createThumbnailer({
            client: {projects: {putThumbnail: async () => { throw {status: 413}; }}},
            requestSnapshot: cb => cb(uri(new Uint8Array(3))), log
        });
        await expect(thumb.maybeUpload('p1')).resolves.toBe(false);
        expect(log).toHaveBeenCalled();
    });
});

describe('session guards', () => {
    const dirtyOffline = async ctx => {
        await ctx.session.start();
        ctx.client.projects.save.mockImplementation(async () => { throw {status: 0}; });
        ctx.handlers.changed();
    };

    test('New and Open do not leave a project that could not be saved', async () => {
        const ctx = make();
        await dirtyOffline(ctx);
        await ctx.session.newProject();
        expect(ctx.client.projects.create).not.toHaveBeenCalled();
        expect(ctx.dialogs.showNotice).toHaveBeenCalledWith('arcPortal.save.notSavedBlock', 'warn', expect.anything());
        ctx.session.open();
        await ctx.dialogs.openProjectPicker.mock.calls[0][0].onPick({id: 'p2'});
        expect(ctx.client.projects.setCurrent).not.toHaveBeenCalled();
        expect(ctx.session.getProject().id).toBe('p1');
        ctx.session.dispose();
    });

    test('a failed load restores the previous project and restarts autosave for it', async () => {
        const ctx = make();
        await ctx.session.start();
        ctx.editor.loadProjectJson.mockImplementationOnce(async () => { throw new Error('boom'); });
        ctx.session.open();
        await ctx.dialogs.openProjectPicker.mock.calls[0][0].onPick({id: 'p2'});
        expect(ctx.session.getProject().id).toBe('p1');
        expect(ctx.session.autosave.isDirty()).toBe(true);
        ctx.session.dispose();
    });

    test('a failed first load shows the unreachable gate', async () => {
        const ctx = make();
        ctx.editor.loadProjectJson.mockImplementation(async () => { throw new Error('boom'); });
        await ctx.session.start();
        expect(ctx.gate.show).toHaveBeenCalledWith('unreachable');
    });

    test('a non-status start failure also shows the unreachable gate', async () => {
        const ctx = make({current: async () => { throw {status: 500}; }});
        await ctx.session.start();
        expect(ctx.gate.show).toHaveBeenCalledWith('unreachable');
    });

    test('a second New while one runs is ignored', async () => {
        const ctx = make();
        await ctx.session.start();
        await Promise.all([ctx.session.newProject(), ctx.session.newProject()]);
        expect(ctx.client.projects.create).toHaveBeenCalledTimes(1);
        ctx.session.dispose();
    });

    test('a pending rename is sent before another project loads; the stale bar is hidden', async () => {
        const ctx = make();
        await ctx.session.start();
        ctx.handlers.title('Renamed');
        await ctx.session.newProject();
        expect(ctx.client.projects.rename).toHaveBeenCalledWith('p1', 'Renamed');
        expect(ctx.dialogs.hideStaleBar).toHaveBeenCalled();
        ctx.session.dispose();
    });

    test('the share hash is dropped before the copy loads', async () => {
        const ctx = make({hash: `#${TOKEN}`});
        ctx.editor.loadProjectJson.mockImplementation(async () => { ctx.calls.push('load'); });
        ctx.dropHash.mockImplementation((h, l) => { ctx.calls.push('drop'); l.hash = ''; });
        await ctx.session.start();
        expect(ctx.calls.indexOf('drop')).toBeLessThan(ctx.calls.indexOf('load'));
    });
});

test('thumbnail: a null snapshot is a failure and clears busy', async () => {
    const log = jest.fn();
    let snap = null;
    const client = {projects: {putThumbnail: jest.fn(async () => {})}};
    let now = 0;
    const thumb = createThumbnailer({client, now: () => now, requestSnapshot: cb => cb(snap), log});
    expect(await thumb.maybeUpload('p1')).toBe(false);
    expect(log).toHaveBeenCalled();
    now = 61000;
    snap = 'data:image/png;base64,AA==';
    expect(await thumb.maybeUpload('p1')).toBe(true);
});
