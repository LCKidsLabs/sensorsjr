const {EventEmitter} = require('events');
const {createEditorAdapter} = require('../src/portal/editor-adapter');

const makeStore = () => {
    const listeners = [];
    const state = {scratchGui: {projectState: {loadingState: 'SHOWING_WITHOUT_ID'}, projectTitle: 'Default'}};
    const store = {
        getState: () => state,
        subscribe: fn => {
            listeners.push(fn);
            return () => listeners.splice(listeners.indexOf(fn), 1);
        },
        dispatched: [],
        dispatch: action => {
            store.dispatched.push(action);
            if (action.type === 'set') {
                state.scratchGui.projectState.loadingState = 'FETCHING_WITH_ID';
                store.notify();
            }
            if (action.type === 'new') {
                state.scratchGui.projectState.loadingState = 'FETCHING_NEW_DEFAULT';
                store.notify();
            }
        },
        notify: () => listeners.slice().forEach(fn => fn()),
        setLoading: value => {
            state.scratchGui.projectState.loadingState = value;
            store.notify();
        },
        setTitle: value => {
            state.scratchGui.projectTitle = value;
            store.notify();
        }
    };
    return store;
};

const make = (extra = {}) => {
    const store = makeStore();
    const vm = new EventEmitter();
    vm.toJSON = () => '{"x":1}';
    vm.assets = [{assetId: 'a', dataFormat: 'svg', data: [1], extra: 1}];
    const stored = [];
    const storage = {
        AssetType: {Project: 'P'},
        DataFormat: {JSON: 'J'},
        builtinHelper: {_store: (...args) => stored.push(args)}
    };
    const adapter = createEditorAdapter(Object.assign({
        store,
        storage,
        vm,
        setProjectId: id => ({type: 'set', id}),
        requestNewProject: () => ({type: 'new'}),
        getDefaultProjectJson: () => '{"d":1}'
    }, extra));
    adapter.attachVm(vm);
    return {store, vm, stored, adapter};
};

const tick = () => new Promise(resolve => setTimeout(resolve, 5));

test('load resolves only on SHOWING_WITH_ID and caches under a fresh key', async () => {
    const {store, stored, adapter} = make();
    let done = false;
    const p = adapter.loadProjectJson('id1', '{"a":1}').then(() => {
        done = true;
    });
    await tick();
    expect(done).toBe(false);
    expect(stored[0]).toEqual(['P', 'J', '{"a":1}', 'id1~1']);
    store.setLoading('LOADING_VM_WITH_ID');
    await tick();
    expect(done).toBe(false);
    store.setLoading('SHOWING_WITH_ID');
    await p;
    expect(done).toBe(true);
    // same id again: a new key, so the reducer sees a change
    const p2 = adapter.loadProjectJson('id1', '{"a":2}');
    await tick();
    expect(stored[1][3]).toBe('id1~2');
    store.setLoading('SHOWING_WITH_ID');
    await p2;
});

test('load rejects on ERROR', async () => {
    const {store, adapter} = make();
    const p = adapter.loadProjectJson('id1', '{}');
    await tick();
    store.setLoading('ERROR');
    await expect(p).rejects.toThrow();
});

test('waits for an in-flight default load before starting', async () => {
    const {store, stored, adapter} = make();
    store.setLoading('LOADING_VM_NEW_DEFAULT');
    const p = adapter.loadProjectJson('id1', '{}');
    await tick();
    expect(stored.length).toBe(0);
    store.setLoading('SHOWING_WITHOUT_ID');
    await tick();
    expect(stored.length).toBe(1);
    store.setLoading('SHOWING_WITH_ID');
    await p;
});

test('loadDefault resolves on SHOWING_WITHOUT_ID', async () => {
    const {store, adapter} = make();
    const p = adapter.loadDefault();
    await tick();
    expect(store.dispatched[0]).toEqual({type: 'new'});
    store.setLoading('SHOWING_WITHOUT_ID');
    await p;
});

test('no onProjectChanged during a load, but after it', async () => {
    const {store, vm, adapter} = make();
    const changed = jest.fn();
    adapter.onProjectChanged(changed);
    const p = adapter.loadProjectJson('id1', '{}');
    await tick();
    vm.emit('PROJECT_CHANGED');
    store.setLoading('SHOWING_WITH_ID');
    vm.emit('PROJECT_CHANGED');
    await p;
    expect(changed).not.toHaveBeenCalled();
    vm.emit('PROJECT_CHANGED');
    expect(changed).toHaveBeenCalledTimes(1);
});

test('title: our own echo is not an edit, a user edit is', () => {
    const applied = [];
    const {store, adapter} = make({applyTitle: t => applied.push(t)});
    const edits = [];
    adapter.onTitleChange(t => edits.push(t));
    adapter.setTitle('Mine');
    expect(applied).toEqual(['Mine']);
    store.setTitle('Mine');
    expect(edits).toEqual([]);
    store.setTitle('Renamed');
    expect(edits).toEqual(['Renamed']);
    // same prop title again while the store differs: forced through null
    adapter.setTitle('Mine');
    expect(applied.slice(-2)).toEqual([null, 'Mine']);
});

test('getAssets maps the vm assets; json comes from the vm', () => {
    const {adapter} = make();
    expect(adapter.getAssets()).toEqual([{assetId: 'a', dataFormat: 'svg', data: [1]}]);
    expect(adapter.getProjectJson()).toBe('{"x":1}');
    expect(adapter.getDefaultProjectJson()).toBe('{"d":1}');
});

test('requestSnapshot uses the renderer when present', () => {
    const {vm, adapter} = make();
    const cb = jest.fn();
    adapter.requestSnapshot(cb);
    expect(cb).toHaveBeenCalledWith(null);
    vm.renderer = {draw: jest.fn(), requestSnapshot: fn => fn('data:image/png;base64,AA==')};
    adapter.requestSnapshot(cb);
    expect(cb).toHaveBeenCalledWith('data:image/png;base64,AA==');
});

test('typing the old name back after the echo is reported', () => {
    const {store, adapter} = make();
    const edits = [];
    adapter.onTitleChange(t => edits.push(t));
    adapter.setTitle('Mine');
    store.setTitle('Mine'); // the echo
    store.setTitle('Other');
    store.setTitle('Mine');
    expect(edits).toEqual(['Other', 'Mine']);
});

test('the pre-load wait also resolves on ERROR; the post-dispatch wait still rejects', async () => {
    const {store, adapter} = make();
    store.setLoading('ERROR');
    const p = adapter.loadProjectJson('id1', '{}');
    await tick();
    expect(store.dispatched).toHaveLength(1); // started despite the ERROR state
    store.setLoading('ERROR');
    await expect(p).rejects.toThrow();
});

test('from NOT_LOADED (no hash parser) the first load starts itself, with the default id for loadDefault', async () => {
    const {store, adapter} = make({defaultProjectId: '0'});
    store.setLoading('NOT_LOADED');
    const p = adapter.loadDefault();
    await tick();
    expect(store.dispatched[0]).toEqual({type: 'set', id: '0'});
    store.setLoading('SHOWING_WITHOUT_ID');
    await p;
});
