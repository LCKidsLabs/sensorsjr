const {createAutosave, referencedAssets} = require('../src/portal/autosave');

const projectJson = md5exts => JSON.stringify({
    targets: [{
        costumes: md5exts.filter(n => !n.endsWith('.wav')).map(md5ext => ({md5ext})),
        sounds: md5exts.filter(n => n.endsWith('.wav')).map(md5ext => ({md5ext}))
    }]
});

const make = (overrides = {}) => {
    const calls = [];
    const listeners = {doc: {}, win: {}};
    const client = {
        assets: {put: jest.fn(async (md5, ext) => { calls.push(`asset:${md5}.${ext}`); return {}; })},
        projects: {
            save: jest.fn(async (id, body, opts) => {
                calls.push('save');
                return {id, savedUtc: `t${client.projects.save.mock.calls.length}`};
            })
        }
    };
    let json = projectJson(['aaa.svg', 'bbb.wav']);
    const hooks = {
        onStale: jest.fn(), onExpired: jest.fn(), onForbidden: jest.fn(), onError: jest.fn(), onSaved: jest.fn()
    };
    const doc = {
        visibilityState: 'visible',
        addEventListener: (n, f) => { listeners.doc[n] = f; },
        removeEventListener: n => { delete listeners.doc[n]; }
    };
    const win = {
        addEventListener: (n, f) => { listeners.win[n] = f; },
        removeEventListener: n => { delete listeners.win[n]; }
    };
    const autosave = createAutosave(Object.assign({
        client,
        getProjectJson: () => json,
        getAssets: () => [
            {assetId: 'aaa', dataFormat: 'svg', data: new Uint8Array([1])},
            {assetId: 'bbb', dataFormat: 'wav', data: new Uint8Array([2])},
            {assetId: 'ccc', dataFormat: 'png', data: new Uint8Array([3])}
        ],
        document: doc,
        window: win
    }, hooks, overrides));
    return {autosave, client, calls, hooks, listeners, doc, setJson: j => { json = j; }};
};

const tick = ms => jest.advanceTimersByTimeAsync(ms);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('referencedAssets', () => {
    test('collects costume and sound md5ext once each', () => {
        expect(referencedAssets(projectJson(['a.svg', 'a.svg', 'b.wav']))).toEqual(['a.svg', 'b.wav']);
        expect(referencedAssets('not json')).toEqual([]);
    });
});

describe('autosave', () => {
    test('saves 4 s after the last change, not before', async () => {
        const {autosave, client} = make();
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(3900);
        autosave.markDirty(); // re-arms
        await tick(3900);
        expect(client.projects.save).not.toHaveBeenCalled();
        await tick(200);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        const [id, body, opts] = client.projects.save.mock.calls[0];
        expect(id).toBe('p1');
        expect(body.savedUtc).toBe('s0');
        expect(body.force).toBe(false);
        expect(opts).toEqual({keepalive: false});
        expect(autosave.isDirty()).toBe(false);
    });

    test('uploads referenced assets before the save, once per session', async () => {
        const {autosave, client, calls} = make();
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(calls).toEqual(['asset:aaa.svg', 'asset:bbb.wav', 'save']);
        autosave.markDirty();
        await tick(4000);
        expect(client.assets.put).toHaveBeenCalledTimes(2);
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        // the stored savedUtc is sent back on the next save
        expect(client.projects.save.mock.calls[1][1].savedUtc).toBe('t1');
    });

    test('an interval save at 30 s picks up a failed save (network) and retries', async () => {
        const {autosave, client, hooks} = make();
        client.projects.save.mockRejectedValueOnce({status: 0});
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(hooks.onError).toHaveBeenCalledWith({status: 0});
        expect(autosave.isDirty()).toBe(true);
        await tick(30000);
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        expect(autosave.isDirty()).toBe(false);
    });

    test('single flight: a change during a save saves again afterwards', async () => {
        const {autosave, client} = make();
        let release;
        client.projects.save.mockImplementationOnce(() => new Promise(resolve => {
            release = () => resolve({savedUtc: 'x'});
        }));
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        autosave.markDirty(); // during the save
        await tick(5000);
        expect(client.projects.save).toHaveBeenCalledTimes(1); // still the one in flight
        release();
        await tick(4000);
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        expect(client.projects.save.mock.calls[1][1].savedUtc).toBe('x');
    });

    test('flush with keepalive on hidden and on pagehide', async () => {
        const {autosave, client, listeners, doc} = make();
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        doc.visibilityState = 'hidden';
        listeners.doc.visibilitychange();
        await tick(0);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        expect(client.projects.save.mock.calls[0][2]).toEqual({keepalive: true});
        autosave.markDirty();
        listeners.win.pagehide();
        await tick(0);
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        expect(client.projects.save.mock.calls[1][2]).toEqual({keepalive: true});
        // nothing dirty: no save
        listeners.win.pagehide();
        await tick(0);
        expect(client.projects.save).toHaveBeenCalledTimes(2);
    });

    test('409 projectStale stops saving; keepMine saves with force', async () => {
        const {autosave, client, hooks} = make();
        client.projects.save.mockRejectedValueOnce({status: 409, code: 'projectStale', savedUtc: 'srv'});
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(hooks.onStale).toHaveBeenCalledTimes(1);
        autosave.markDirty();
        await tick(40000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        await autosave.keepMine();
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        expect(client.projects.save.mock.calls[1][1].force).toBe(true);
        // force applies once
        autosave.markDirty();
        await tick(4000);
        expect(client.projects.save.mock.calls[2][1].force).toBe(false);
    });

    test('401 pauses with onExpired and keeps the work; resume saves it', async () => {
        const {autosave, client, hooks} = make();
        client.projects.save.mockRejectedValueOnce({status: 401});
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(hooks.onExpired).toHaveBeenCalledTimes(1);
        expect(autosave.isDirty()).toBe(true);
        await tick(60000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        await autosave.resume();
        expect(client.projects.save).toHaveBeenCalledTimes(2);
        expect(autosave.isDirty()).toBe(false);
    });

    test('403 reports forbidden', async () => {
        const {autosave, client, hooks} = make();
        client.projects.save.mockRejectedValueOnce({status: 403});
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(hooks.onForbidden).toHaveBeenCalledTimes(1);
    });

    test('an asset that is too large blocks the project save until the next change', async () => {
        const {autosave, client, hooks} = make();
        client.assets.put.mockRejectedValueOnce({status: 413, code: 'assetTooLarge'});
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        await tick(4000);
        expect(hooks.onError).toHaveBeenCalledWith({status: 413, code: 'assetTooLarge'});
        expect(client.projects.save).not.toHaveBeenCalled();
        await tick(60000);
        expect(client.assets.put).toHaveBeenCalledTimes(1); // no retry loop
        autosave.markDirty();
        await tick(4000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
    });

    test('start with dirty saves the default project; stop clears timers and listeners', async () => {
        const {autosave, client, listeners} = make();
        autosave.start({id: 'p1', savedUtc: 's0', dirty: true});
        await tick(4000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        expect(Object.keys(listeners.doc)).toEqual(['visibilitychange']);
        autosave.stop();
        expect(listeners.doc).toEqual({});
        autosave.markDirty(); // ignored: no project
        await tick(60000);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
    });
});

describe('keepalive flush', () => {
    test('does not wait for uploads: the project PUT goes out at once', async () => {
        const {autosave, client} = make();
        let release;
        client.assets.put.mockImplementation(() => new Promise(resolve => { release = resolve; }));
        autosave.start({id: 'p1', savedUtc: 's0'});
        autosave.markDirty();
        autosave.flush({keepalive: true});
        await tick(0);
        expect(client.projects.save).toHaveBeenCalledTimes(1);
        expect(client.projects.save.mock.calls[0][2]).toEqual({keepalive: true});
        expect(client.assets.put).toHaveBeenCalledTimes(1); // started, not awaited
        release({});
    });
});
