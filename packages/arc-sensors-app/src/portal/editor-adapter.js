/*
 * The editor adapter the project session drives (see project-session.js). Everything that touches the
 * GUI is injected, so the pure parts are unit tested with a fake redux store and a fake vm.
 *
 * Loading: the project JSON goes into the storage's built-in cache under a fresh key, then the GUI's own
 * path runs (setProjectId -> fetch -> vm.loadProject). Loading is done when the redux loading state is
 * SHOWING_WITH_ID. Because every load uses a new key, loading the same project id twice is never a
 * no-op in the reducer.
 */
const SHOWING = ['SHOWING_WITH_ID', 'SHOWING_WITHOUT_ID'];
const LOAD_TIMEOUT_MS = 60000;

const createEditorAdapter = options => {
    const {store, storage, setProjectId, requestNewProject, getDefaultProjectJson} = options;
    const defaultProjectId = options.defaultProjectId === undefined ? '0' : options.defaultProjectId;
    const applyTitle = options.applyTitle || (() => {});
    const applyReadOnly = options.applyReadOnly || (() => {});
    const applyAssetResolver = options.applyAssetResolver || (() => {});
    const timers = options.timers || {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: id => clearTimeout(id)
    };

    let vm = options.vm || null;
    let vmAttached = null;
    let vmWaiters = [];
    let loading = false;
    let seq = 0;
    let changedCb = null;
    let titleCb = null;
    let echoTitle = null; // the title we set; the store echoing it is not a user edit
    let propTitle; // the last title handed to the GUI as the projectTitle prop

    const loadingState = () => store.getState().scratchGui.projectState.loadingState;
    const storeTitle = () => store.getState().scratchGui.projectTitle;
    const currentVm = () => vm || store.getState().scratchGui.vm || null;

    const attachVm = next => {
        vm = next;
        if (vm) {
            const waiters = vmWaiters;
            vmWaiters = [];
            waiters.forEach(resolve => resolve());
        }
        if (!vm || vmAttached === vm || typeof vm.on !== 'function') return;
        vmAttached = vm;
        vm.on('PROJECT_CHANGED', () => {
            if (!loading && changedCb) changedCb();
        });
    };

    // Resolves when the loading state is one of `targets`; rejects on ERROR or timeout.
    const waitFor = (targets, resolveOnError) => new Promise((resolve, reject) => {
        let timer = null;
        let unsubscribe = null;
        let settled = false;
        const finish = err => {
            settled = true;
            if (timer !== null) timers.clearTimeout(timer);
            if (unsubscribe) unsubscribe();
            if (err) reject(err);
            else resolve();
        };
        const check = () => {
            if (settled) return;
            const state = loadingState();
            if (targets.indexOf(state) !== -1) finish(null);
            else if (state === 'ERROR') finish(resolveOnError ? null : new Error('The editor could not load the project'));
        };
        timer = timers.setTimeout(() => finish(new Error('Loading the project timed out')), LOAD_TIMEOUT_MS);
        unsubscribe = store.subscribe(check);
        check();
    });

    // One macrotask, so a PROJECT_CHANGED emitted right after the load is still swallowed.
    const settle = () => new Promise(resolve => timers.setTimeout(resolve, 0));

    // The GUI does not start a project by itself (no hash-parser wrapper), so from NOT_LOADED we start the
    // first one ourselves, once the GUI has mounted (its vm exists); otherwise wait for a settled state.
    const whenReady = async () => {
        if (loadingState() === 'NOT_LOADED') {
            if (!currentVm()) await new Promise(resolve => vmWaiters.push(resolve));
            await settle();
        } else {
            await waitFor(SHOWING, true); // never start while a project is still loading
        }
    };

    const run = async (start, targets) => {
        await whenReady();
        loading = true;
        try {
            start();
            await waitFor(targets);
            await settle();
        } finally {
            loading = false;
        }
    };

    // Title edits: the store's projectTitle changes for a reason other than our own setTitle.
    let lastStoreTitle = null;
    try {
        lastStoreTitle = storeTitle();
    } catch (e) {
        lastStoreTitle = null;
    }
    store.subscribe(() => {
        let title;
        try {
            title = storeTitle();
        } catch (e) {
            return;
        }
        if (title === lastStoreTitle) return;
        lastStoreTitle = title;
        if (loading || !titleCb) return;
        const echo = title === echoTitle;
        echoTitle = null; // one echo at most; typing the old name back later is a user edit
        if (!echo) titleCb(title);
    });

    return {
        attachVm,

        loadProjectJson: (id, json) => run(() => {
            seq += 1;
            const key = `${id}~${seq}`;
            storage.builtinHelper._store(storage.AssetType.Project, storage.DataFormat.JSON, json, key);
            store.dispatch(setProjectId(key));
        }, ['SHOWING_WITH_ID']),

        loadDefault: () => run(() => store.dispatch(loadingState() === 'NOT_LOADED' ?
            setProjectId(defaultProjectId) : requestNewProject(false)), ['SHOWING_WITHOUT_ID']),

        getDefaultProjectJson: () => getDefaultProjectJson(),

        setTitle (name) {
            echoTitle = name;
            if (propTitle === name && storeTitle() !== name) applyTitle(null); // force the GUI to re-read it
            propTitle = name;
            applyTitle(name);
        },

        onTitleChange (cb) {
            titleCb = cb;
        },

        onProjectChanged (cb) {
            changedCb = cb;
        },

        setReadOnly: readOnly => applyReadOnly(!!readOnly),

        setAssetResolver: fn => applyAssetResolver(fn),

        getProjectJson: () => currentVm().toJSON(),

        getAssets: () => (currentVm().assets || []).map(asset => ({
            assetId: asset.assetId,
            dataFormat: asset.dataFormat,
            data: asset.data
        })),

        requestSnapshot (cb) {
            const renderer = currentVm() && currentVm().renderer;
            if (!renderer || typeof renderer.requestSnapshot !== 'function') {
                cb(null);
                return;
            }
            if (typeof renderer.draw === 'function') renderer.draw();
            renderer.requestSnapshot(cb);
        }
    };
};

module.exports = {SHOWING, LOAD_TIMEOUT_MS, createEditorAdapter};
