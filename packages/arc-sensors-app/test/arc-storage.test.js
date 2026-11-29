const {getLibraryAssetUrl, createArcStorage} = require('../src/arc-storage');

class FakeStorage {
    constructor () {
        this.AssetType = {ImageVector: 'iv', ImageBitmap: 'ib', Sound: 'snd', Project: 'proj'};
        this.DataFormat = {SVG: 'svg', WAV: 'wav', JSON: 'json'};
        this.stored = [];
        this.stores = [];
        this.builtinHelper = {_store: (...args) => this.stored.push(args)};
    }
    addWebStore (types, getConfig) {
        this.stores.push({types, getConfig});
    }
}

const defaults = () => [
    {id: 0, assetType: 'Project', dataFormat: 'JSON', data: '{}'},
    {id: 'abc', assetType: 'ImageVector', dataFormat: 'SVG', data: new Uint8Array(1)}
];

describe('arc-storage', () => {
    test('getLibraryAssetUrl is relative and lower-cases the format', () => {
        expect(getLibraryAssetUrl('abc123', 'SVG')).toBe('library/abc123.svg');
        expect(getLibraryAssetUrl('abc123', 'wav')).toBe('library/abc123.wav');
    });

    test('caches the default project and serves library assets from library/', () => {
        const storage = createArcStorage({ScratchStorage: FakeStorage, buildDefaultProject: defaults});
        expect(storage.scratchStorage.stored).toHaveLength(2);
        const libraryStore = storage.scratchStorage.stores[0];
        expect(libraryStore.getConfig({assetId: 'abc', dataFormat: 'svg'})).toBe('library/abc.svg');
        expect(storage.getLibraryAssetUrl('abc', 'SVG')).toBe('library/abc.svg');
    });

    test('web-store URLs are absolute against the page, so the asset worker (chunks/*.js) cannot misresolve them', () => {
        const storage = createArcStorage({
            ScratchStorage: FakeStorage, buildDefaultProject: defaults, baseUrl: 'https://sensorsjr.example/'
        });
        const [library, music] = storage.scratchStorage.stores;
        expect(library.getConfig({assetId: 'abc', dataFormat: 'svg'})).toBe('https://sensorsjr.example/library/abc.svg');
        expect(music.getConfig({assetId: 'm', dataFormat: 'wav'}))
            .toBe('https://sensorsjr.example/static/extension-assets/scratch3_music/m.wav');
        // a worker at /chunks/x.js resolving a relative URL would get /chunks/library/abc.svg
        expect(new URL('library/abc.svg', 'https://sensorsjr.example/chunks/x.js').pathname).toBe('/chunks/library/abc.svg');
        expect(new URL(library.getConfig({assetId: 'abc', dataFormat: 'svg'}), 'https://sensorsjr.example/chunks/x.js').pathname)
            .toBe('/library/abc.svg');
    });

    test('portal asset store comes after the library and music stores and is skipped without a resolver', () => {
        const storage = createArcStorage({ScratchStorage: FakeStorage, buildDefaultProject: defaults});
        const stores = storage.scratchStorage.stores;
        expect(stores).toHaveLength(3);
        const portal = stores[2];
        expect(portal.types).toEqual(['iv', 'ib', 'snd']);
        expect(portal.getConfig({assetId: 'abc', dataFormat: 'svg'})).toBeNull();
    });

    test('setPortalAssetResolver sends credentials, and null skips the store', () => {
        const storage = createArcStorage({ScratchStorage: FakeStorage, buildDefaultProject: defaults});
        const portal = storage.scratchStorage.stores[2];
        const resolver = jest.fn((id, format) => (id === 'none' ? null : `https://p/assets/${id}.${format}`));
        storage.setPortalAssetResolver(resolver);
        expect(portal.getConfig({assetId: 'abc', dataFormat: 'png'}))
            .toEqual({url: 'https://p/assets/abc.png', credentials: 'include'});
        expect(resolver).toHaveBeenCalledWith('abc', 'png');
        expect(portal.getConfig({assetId: 'none', dataFormat: 'png'})).toBeNull();
        storage.setPortalAssetResolver(null);
        expect(portal.getConfig({assetId: 'abc', dataFormat: 'png'})).toBeNull();
    });

    test('saveProject resolves without calling fetch', async () => {
        const original = global.fetch;
        global.fetch = jest.fn();
        try {
            const storage = createArcStorage({ScratchStorage: FakeStorage, buildDefaultProject: defaults});
            await expect(storage.saveProject(null, '{}', {})).resolves.toEqual({id: 0});
            await expect(storage.saveProject(7, '{}', {})).resolves.toEqual({id: 7});
            expect(global.fetch).not.toHaveBeenCalled();
        } finally {
            global.fetch = original;
        }
    });

    test('setTranslatorFunction re-caches the default project', () => {
        const build = jest.fn(defaults);
        const storage = createArcStorage({ScratchStorage: FakeStorage, buildDefaultProject: build});
        const translator = () => 'x';
        storage.setTranslatorFunction(translator);
        expect(build).toHaveBeenLastCalledWith(translator);
    });
});
