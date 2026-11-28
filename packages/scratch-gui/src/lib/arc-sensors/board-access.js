// Arrow Sensors Junior: how the GUI reaches the board manager that the extension keeps on the runtime
// (`vm.runtime.arcSensors`). Only that object's public API is used, never the VM's internals.

const EXTENSION_ID = 'arcSensors';

/**
 * @param {object} vm - the VM.
 * @returns {object|null} the board manager, or null while the extension is not loaded.
 */
const getArcBoard = vm => (vm && vm.runtime && vm.runtime.arcSensors) || null;

/**
 * Load the Sensors extension if it is not loaded yet, and resolve its board manager. Loading a
 * built-in extension does not mark the project as changed.
 * @param {object} vm - the VM.
 * @returns {Promise<object>} the board manager.
 */
const ensureArcSensors = vm => {
    const existing = getArcBoard(vm);
    if (existing) return Promise.resolve(existing);
    const loaded = vm.extensionManager.isExtensionLoaded(EXTENSION_ID) ?
        Promise.resolve() :
        vm.extensionManager.loadExtensionURL(EXTENSION_ID);
    return loaded.then(() => {
        const board = getArcBoard(vm);
        if (!board) throw new Error('The Sensors extension did not provide a board');
        return board;
    });
};

/**
 * `?board=sim` starts on the simulated board (screenshots, classrooms without hardware).
 * @param {object} board - the board manager.
 * @param {string} [search] - a query string; defaults to the page's.
 * @returns {Promise|null} the board's answer, or null when the URL does not ask for it.
 */
const startFromUrl = (board, search) => {
    const query = typeof search === 'string' ? search :
        (typeof window !== 'undefined' && window.location ? window.location.search : '');
    const value = new URLSearchParams(query).get('board');
    if (value === 'sim') return board.useSimulated();
    return null;
};

export {
    ensureArcSensors,
    getArcBoard,
    startFromUrl
};
