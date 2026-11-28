/*
 * Arrow Sensors storage. Saves nothing to a server in Phase 1.
 * Library media (sprites, costumes, backdrops, sounds) is served from library/<assetId>.<ext>, relative to the page.
 *
 * The scratch-gui exports are injected (see createArcStorage) so this module has no dependency on the
 * browser-only bundle and can be unit tested.
 */

const LIBRARY_DIR = 'library';

const getLibraryAssetUrl = (assetId, dataFormat) =>
    `${LIBRARY_DIR}/${assetId}.${String(dataFormat).toLowerCase()}`;

/**
 * @param {object} gui The scratch-gui standalone exports: {ScratchStorage, buildDefaultProject}.
 * @returns {object} A GUIStorage.
 */
const createArcStorage = ({ScratchStorage, buildDefaultProject}) => {
    const scratchStorage = new ScratchStorage();
    let translator;

    const cacheDefaultProject = () => {
        buildDefaultProject(translator).forEach(asset => scratchStorage.builtinHelper._store(
            scratchStorage.AssetType[asset.assetType],
            scratchStorage.DataFormat[asset.dataFormat],
            asset.data,
            asset.id
        ));
    };

    cacheDefaultProject();

    scratchStorage.addWebStore(
        [scratchStorage.AssetType.ImageVector, scratchStorage.AssetType.ImageBitmap, scratchStorage.AssetType.Sound],
        asset => getLibraryAssetUrl(asset.assetId, asset.dataFormat)
    );

    // the music extension's samples
    scratchStorage.addWebStore(
        [scratchStorage.AssetType.Sound],
        asset => `static/extension-assets/scratch3_music/${asset.assetId}.${asset.dataFormat}`
    );

    return {
        scratchStorage,

        setTranslatorFunction (fn) {
            translator = fn;
            cacheDefaultProject();
        },

        getLibraryAssetUrl,

        // Phase 1 saves nothing; a later phase replaces this.
        saveProject (projectId) {
            return Promise.resolve({id: projectId || 0});
        },

        saveProjectThumbnail () {}
    };
};

module.exports = {LIBRARY_DIR, getLibraryAssetUrl, createArcStorage};
