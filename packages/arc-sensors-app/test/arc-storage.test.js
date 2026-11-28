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
