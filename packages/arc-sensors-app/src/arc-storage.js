/*
 * Arrow Sensors Junior storage. Saves nothing to a server in Phase 1.
 * Library media (sprites, costumes, backdrops, sounds) is served from library/<assetId>.<ext>, relative to the page.
 *
 * The scratch-gui exports are injected (see createArcStorage) so this module has no dependency on the
 * browser-only bundle and can be unit tested.
 */

const LIBRARY_DIR = 'library';

const getLibraryAssetUrl = (assetId, dataFormat) =>
    `${LIBRARY_DIR}/${assetId}.${String(dataFormat).toLowerCase()}`;

// scratch-storage fetches assets in a Web Worker whose script is chunks/<name>.js, and a relative URL resolves
// against that script, not the page (library/x.svg becomes chunks/library/x.svg, a 404). The URLs the web stores
// return are therefore made absolute against the page first.
const pageBase = () => (typeof document !== 'undefined' && document.baseURI ? document.baseURI : null);
const absoluteUrl = (relative, base) => (base ? new URL(relative, base).href : relative);

/**
 * @param {object} gui The scratch-gui standalone exports: {ScratchStorage, buildDefaultProject}, plus an optional
 *   baseUrl (default: the page's document.baseURI) that web-store URLs are resolved against.
 * @returns {object} A GUIStorage.
 */
const createArcStorage = ({ScratchStorage, buildDefaultProject, baseUrl = pageBase()}) => {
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
        asset => absoluteUrl(getLibraryAssetUrl(asset.assetId, asset.dataFormat), baseUrl)
    );

    // the music extension's samples
    scratchStorage.addWebStore(
        [scratchStorage.AssetType.Sound],
        asset => absoluteUrl(`static/extension-assets/scratch3_music/${asset.assetId}.${asset.dataFormat}`, baseUrl)
    );

    // Portal project assets (owner copies, or a read-only view's copies), after the library store.
    // fn(assetId, dataFormat) returns a URL, or null to skip this store (a failing store falls through).
    let portalAssetResolver = null;
    scratchStorage.addWebStore(
        [scratchStorage.AssetType.ImageVector, scratchStorage.AssetType.ImageBitmap, scratchStorage.AssetType.Sound],
        asset => {
            const url = portalAssetResolver ? portalAssetResolver(asset.assetId, asset.dataFormat) : null;
            return url ? {url, credentials: 'include'} : null;
        }
    );

    return {
        scratchStorage,

        setPortalAssetResolver (fn) {
            portalAssetResolver = fn || null;
        },

        getTranslatorFunction: () => translator,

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
