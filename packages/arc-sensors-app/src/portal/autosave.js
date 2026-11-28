/*
 * Autosave for the open portal project (rules ported from the BIPES storage.js).
 *
 * Dirty on markDirty(); save 4 s after the last change, and every 30 s while dirty; one save at a time;
 * a change during a save re-arms the debounce; assets referenced by the project JSON are uploaded before
 * the project save and only once per session; flush on hidden / pagehide uses keepalive.
 *
 * Everything is injected so it runs under jest with fake timers:
 *   client            the portal client (projects.save, assets.put)
 *   getProjectJson()  the project JSON string (vm.toJSON())
 *   getAssets()       array of {assetId, dataFormat, data: Uint8Array} the editor holds (vm.assets)
 *   timers            {setTimeout, clearTimeout, setInterval, clearInterval} (default: globals)
 *   onStale/onExpired/onForbidden/onError(err)/onSaved({savedUtc, projectJson})
 */

const DEBOUNCE_MS = 4000;
const INTERVAL_MS = 30000;

// Errors that retrying cannot fix until the user changes something.
const HARD_CODES = ['assetTooLarge', 'assetQuotaReached', 'assetTypeNotAllowed', 'assetHashMismatch',
    'projectTooLarge', 'invalidProjectJson'];

const defaultTimers = () => ({
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: id => clearTimeout(id),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: id => clearInterval(id)
});

/** The md5ext values (costumes and sounds) a project JSON refers to. */
const referencedAssets = projectJson => {
    const found = [];
    let project;
    try {
        project = typeof projectJson === 'string' ? JSON.parse(projectJson) : projectJson;
    } catch (e) {
        return found;
    }
    const targets = (project && project.targets) || [];
    targets.forEach(target => {
        ['costumes', 'sounds'].forEach(key => {
            (target[key] || []).forEach(item => {
                if (item && item.md5ext && found.indexOf(item.md5ext) < 0) found.push(item.md5ext);
            });
        });
    });
    return found;
};

const createAutosave = options => {
    const {client, getProjectJson, getAssets} = options;
    const timers = options.timers || defaultTimers();
    const doc = options.document;
    const win = options.window;
    const noop = () => {};
    const onStale = options.onStale || noop;
    const onExpired = options.onExpired || noop;
    const onForbidden = options.onForbidden || noop;
    const onError = options.onError || noop;
    const onSaved = options.onSaved || noop;

    let project = null; // {id, savedUtc}
    let dirty = false;
    let inflight = null;
    let paused = null; // 'stale' | 'expired' | 'forbidden' | null
    let blocked = false; // a hard error: wait for the next change
    let force = false;
    let changedDuringSave = false;
    let debounceTimer = null;
    let intervalTimer = null;
    let uploaded = new Set();
    let listening = false;

    const clearDebounce = () => {
        if (debounceTimer !== null) {
            timers.clearTimeout(debounceTimer);
            debounceTimer = null;
        }
    };

    const armDebounce = () => {
        clearDebounce();
        debounceTimer = timers.setTimeout(() => {
            debounceTimer = null;
            save({});
        }, DEBOUNCE_MS);
    };

    const handleError = err => {
        const status = err && err.status;
        dirty = true;
        if (status === 401) {
            paused = 'expired';
            onExpired(err);
        } else if (status === 403) {
            paused = 'forbidden';
            onForbidden(err);
        } else if (status === 409 && err.code === 'projectStale') {
            paused = 'stale';
            onStale(err);
        } else {
            if (status !== 0 && (HARD_CODES.indexOf(err && err.code) >= 0 || status === 413)) blocked = true;
            onError(err);
        }
    };

    const uploadAssets = async projectJson => {
        const wanted = referencedAssets(projectJson).filter(md5ext => !uploaded.has(md5ext));
        if (!wanted.length) return;
        const byName = {};
        (getAssets() || []).forEach(asset => {
            if (asset && asset.data) {
                byName[`${asset.assetId}.${String(asset.dataFormat).toLowerCase()}`] = asset;
            }
        });
        for (const md5ext of wanted) {
            const asset = byName[md5ext.toLowerCase()] || byName[md5ext];
            if (!asset) continue; // not loaded in this session, nothing to send
            const dot = md5ext.lastIndexOf('.');
            await client.assets.put(md5ext.slice(0, dot), md5ext.slice(dot + 1).toLowerCase(), asset.data);
            uploaded.add(md5ext);
        }
    };

    const doSave = async opts => {
        const useForce = force;
        dirty = false; // a change during the save sets it again
        const sentProject = project;
        try {
            const projectJson = getProjectJson();
            if (opts.keepalive) {
                // the page is going away: never let uploads delay the project PUT; a later save re-sends any missing
                uploadAssets(projectJson).catch(() => {});
            } else {
                await uploadAssets(projectJson);
            }
            if (project !== sentProject) return false; // another project was opened meanwhile
            const result = await client.projects.save(
                project.id,
                {projectJson, savedUtc: project.savedUtc, force: useForce},
                {keepalive: !!opts.keepalive}
            );
            if (project !== sentProject) return false;
            project.savedUtc = result && result.savedUtc;
            if (useForce) force = false;
            blocked = false;
            onSaved({savedUtc: project.savedUtc, projectJson});
            return true;
        } catch (err) {
            if (project !== sentProject) return false;
            handleError(err);
            return false;
        }
    };

    function save (opts) {
        opts = opts || {};
        if (!project || paused || (blocked && !opts.override)) return Promise.resolve(false);
        if (inflight) return inflight;
        if (!dirty && !force) return Promise.resolve(false);
        changedDuringSave = false;
        inflight = doSave(opts).then(result => {
            inflight = null;
            // a change arrived while saving: wait the debounce again, then save the newer state
            if (changedDuringSave && project && !paused) armDebounce();
            changedDuringSave = false;
            return result;
        });
        return inflight;
    }

    const flush = opts => {
        clearDebounce();
        if (inflight) {
            return inflight.then(() => save(opts), () => save(opts));
        }
        return save(opts);
    };

    const onVisibility = () => {
        if (doc && doc.visibilityState === 'hidden') flush({keepalive: true});
    };
    const onPageHide = () => {
        flush({keepalive: true});
    };

    const stop = () => {
        clearDebounce();
        if (intervalTimer !== null) {
            timers.clearInterval(intervalTimer);
            intervalTimer = null;
        }
        if (listening) {
            if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVisibility);
            if (win && win.removeEventListener) win.removeEventListener('pagehide', onPageHide);
            listening = false;
        }
        project = null;
        dirty = false;
        paused = null;
        blocked = false;
        force = false;
    };

    return {
        /** Begin autosaving `project` ({id, savedUtc, dirty}); a first save is due when `dirty` is set. */
        start (next) {
            stop();
            project = {id: next.id, savedUtc: next.savedUtc};
            uploaded = new Set();
            intervalTimer = timers.setInterval(() => {
                if (dirty && !inflight) save({});
            }, INTERVAL_MS);
            if (!listening) {
                if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVisibility);
                if (win && win.addEventListener) win.addEventListener('pagehide', onPageHide);
                listening = true;
            }
            if (next.dirty) {
                dirty = true;
                armDebounce();
            }
        },

        stop,

        markDirty () {
            if (!project || paused) return;
            dirty = true;
            blocked = false;
            if (inflight) changedDuringSave = true;
            armDebounce();
        },

        flush,

        /** After a stale 409: the next save overwrites the server copy. */
        keepMine () {
            if (!project) return Promise.resolve(false);
            paused = null;
            force = true;
            dirty = true;
            return flush({});
        },

        /** After sign-in again (401) or any pause: save what is kept. */
        resume () {
            if (!project) return Promise.resolve(false);
            paused = null;
            return flush({});
        },

        pausedReason: () => paused,
        isDirty: () => dirty || !!inflight,
        isSaving: () => !!inflight,
        savedUtc: () => (project ? project.savedUtc : null)
    };
};

module.exports = {DEBOUNCE_MS, INTERVAL_MS, referencedAssets, createAutosave};
