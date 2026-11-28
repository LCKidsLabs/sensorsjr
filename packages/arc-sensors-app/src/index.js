/* Entry: mounts the standalone editor (global GUI, loaded by index.html) with Arrow Sensors Junior storage and the Arrow Circuits sign-in, gate and project session. */
const {
    EditorState, createStandaloneRoot, setAppElement, ScratchStorage, buildDefaultProject,
    setProjectId, requestNewProject, defaultProjectId
} = require('@scratch/scratch-gui/standalone');
const {createArcStorage} = require('./arc-storage');
const {openAbout} = require('./about-dialog');
const {resolvePortalBase, editorUrl} = require('./portal/config');
const {createPortalClient} = require('./portal/arc-portal');
const {createI18n} = require('./portal/i18n');
const {createGate} = require('./portal/gate');
const {friendlyError} = require('./portal/errors');
const {parseHash, dropHash} = require('./portal/hash');
const {createProjectSession} = require('./portal/project-session');
const {createEditorAdapter} = require('./portal/editor-adapter');

const container = document.getElementById('app');
setAppElement(container);

// The locale follows the GUI's own (redux) locale; English until the store exists.
let currentT = createI18n('en');
const t = (key, vars) => currentT(key, vars);

const client = createPortalClient({
    portalBase: resolvePortalBase(window.location),
    fetch: window.fetch.bind(window),
    now: Date.now
});

let session = null;
const gate = createGate({
    document,
    t,
    client,
    location: window.location,
    onOpenMine: () => session && session.openMine()
});
gate.show('checking');

const arcStorage = createArcStorage({ScratchStorage, buildDefaultProject});
const state = new EditorState({showTelemetryModal: false}, () => ({storage: arcStorage}));
const {store} = state;

// What re-rendering the same root can change: read-only (player only), the title prop, the account.
const view = {readOnly: false, projectTitle: undefined};
let root = null;
let vmReady = null; // adapter.attachVm, once the adapter exists
let pendingVm = null;

const accountProps = () => (client.status === 'signedIn' && client.user && client.user.authenticated ?
    {
        displayName: client.user.displayName,
        signOutHref: client.logoutUrl(editorUrl(window.location))
    } :
    null);

const render = () => {
    root.render({
        canSave: false,
        canCreateNew: false,
        canShare: true,
        enableCommunity: false,
        showComingSoon: false,
        canEditTitle: !view.readOnly,
        backpackVisible: false,
        projectHost: '',
        assetHost: '',
        noBeforeUnloadHandler: true,
        isPlayerOnly: view.readOnly,
        projectTitle: view.projectTitle,
        onClickAbout: openAbout,
        onClickLogo: openAbout,
        onShare: () => session && session.share(),
        onSeeCommunity: () => {},
        arcOnNew: () => session && session.newProject(),
        arcOnOpen: () => session && session.open(),
        arcAccount: accountProps(),
        onVmInit: vm => {
            pendingVm = vm;
            if (vmReady) vmReady(vm);
        }
    });
};

root = createStandaloneRoot(state, container);
render();

const adapter = createEditorAdapter({
    store,
    storage: arcStorage.scratchStorage,
    setProjectId,
    requestNewProject,
    defaultProjectId,
    getDefaultProjectJson: () => {
        const translator = arcStorage.getTranslatorFunction();
        return String((translator ? buildDefaultProject(translator) : buildDefaultProject())[0].data);
    },
    applyTitle: title => {
        view.projectTitle = title === null ? null : title;
        render();
    },
    applyReadOnly: readOnly => {
        view.readOnly = readOnly;
        render();
    },
    applyAssetResolver: fn => arcStorage.setPortalAssetResolver(fn)
});
vmReady = adapter.attachVm;
if (pendingVm) adapter.attachVm(pendingVm);

// Follow the GUI's locale for the app's own strings.
let lastLocale = null;
const syncLocale = () => {
    const locales = store.getState().locales;
    const locale = locales && locales.locale;
    if (!locale || locale === lastLocale) return;
    lastLocale = locale;
    currentT = createI18n(locale);
    if (gate.mode()) gate.show(gate.mode());
};
store.subscribe(syncLocale);
syncLocale();

client.onChange(render);

session = createProjectSession({
    client,
    gate,
    t,
    friendlyError,
    parseHash,
    dropHash,
    location: window.location,
    history: window.history,
    document,
    window,
    editor: adapter
});
session.start();
