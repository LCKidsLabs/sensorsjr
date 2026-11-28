/* Entry: mounts the standalone editor (global GUI, loaded by index.html) with Arrow Sensors storage. */
const {
    EditorState, createStandaloneRoot, setAppElement, ScratchStorage, buildDefaultProject
} = require('@scratch/scratch-gui/standalone');
const {createArcStorage} = require('./arc-storage');
const {openAbout} = require('./about-dialog');

const container = document.getElementById('app');
setAppElement(container);

const arcStorage = createArcStorage({ScratchStorage, buildDefaultProject});
const state = new EditorState({showTelemetryModal: false}, () => ({storage: arcStorage}));

createStandaloneRoot(state, container).render({
    canSave: false,
    canShare: false,
    enableCommunity: false,
    showComingSoon: false,
    canEditTitle: true,
    backpackVisible: false,
    projectHost: '',
    assetHost: '',
    onClickAbout: openAbout,
    onClickLogo: openAbout
});
