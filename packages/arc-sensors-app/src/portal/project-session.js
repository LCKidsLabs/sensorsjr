/*
 * The project session: start-up routing, the open project, New / Open / rename / share, read-only views,
 * and the sign-in checks while the editor is open. Everything is injected (see createProjectSession).
 *
 * `editor` adapter (built by the wiring code):
 *   loadProjectJson(id, json)  -> Promise  load a non-blank project JSON as project `id`
 *   loadDefault()              -> Promise  load the editor's default project
 *   getDefaultProjectJson()    -> string   the default project as JSON (for create)
 *   setTitle(name)             set the title box
 *   onTitleChange(cb)          cb(title) when the user edits the title
 *   onProjectChanged(cb)       cb() on vm PROJECT_CHANGED
 *   setReadOnly(bool)          player-only, no saving, no title edit
 *   setAssetResolver(fn)       fn(assetId, dataFormat) -> url | null for the portal asset web store
 *   getProjectJson()           vm.toJSON()
 *   getAssets()                [{assetId, dataFormat, data}] from vm.assets
 *   requestSnapshot(cb)        cb(pngDataUri)
 */
const {createAutosave} = require('./autosave');
const {createThumbnailer} = require('./thumbnail');

const RENAME_DEBOUNCE_MS = 1000;
const NAME_MAX = 120;

const blank = json => json === null || json === undefined || !String(json).trim();

const createProjectSession = options => {
    const {client, gate, t, friendlyError, parseHash, dropHash, location, history, editor} = options;
    const doc = options.document;
    const win = options.window;
    const timers = options.timers || {
        setTimeout: (fn, ms) => setTimeout(fn, ms),
        clearTimeout: id => clearTimeout(id),
        setInterval: (fn, ms) => setInterval(fn, ms),
        clearInterval: id => clearInterval(id)
    };
    let dialogsModule = options.dialogs || null;
    const dialogs = () => {
        if (!dialogsModule) dialogsModule = require('./dialogs');
        return dialogsModule;
    };
    const editorUrl = () => location.origin + location.pathname;

    let project = null; // {id, name, savedUtc, shareToken}
    let readOnly = false;
    let loading = false;
    let entered = false; // the start-up routing has run to the end (gate released)
    let enterPromise = null;
    let halted = false; // a final refusal (forbidden, viewDenied): do not retry until openMine
    let expired = false; // the expired gate is up
    let renameTimer = null;
    let pendingRename = null; // {id, name} waiting on renameTimer
    let busy = false; // a New / Open / openMine / reload flow is running
    let disposed = false;

    const thumbnailer = createThumbnailer({
        client,
        requestSnapshot: cb => editor.requestSnapshot(cb),
        now: options.now,
        scaleDown: options.scaleDown
    });

    const notify = (text, kind) => dialogs().showNotice(text, kind || 'error', {document: doc});

    const autosave = createAutosave({
        client,
        getProjectJson: () => editor.getProjectJson(),
        getAssets: () => editor.getAssets(),
        timers,
        document: doc,
        window: win,
        onSaved: () => {
            if (project) thumbnailer.maybeUpload(project.id);
        },
        onStale: () => {
            dialogs().showStaleBar({
                t,
                document: doc,
                onReload: () => reloadFromServer(),
                onKeepMine: () => {
                    dialogs().hideStaleBar();
                    autosave.keepMine();
                }
            });
        },
        onExpired: () => {
            expired = true;
            gate.show('expired');
        },
        onForbidden: () => gate.show('forbidden'),
        onError: err => {
            if (err && err.status === 0) notify(t('arcPortal.save.notSaved'), 'warn');
            else notify(friendlyError(err, t), 'error');
        }
    });

    // ---------------------------------------------------------------- loading

    /** Put a ProjectDto (or view DTO) into the editor. Returns after the editor reports it loaded. */
    const loadDto = async (dto, {owner}) => {
        loading = true;
        const previous = project ? Object.assign({}, project) : null;
        try {
            autosave.stop();
            dialogs().hideStaleBar();
            if (renameTimer !== null) {
                timers.clearTimeout(renameTimer);
                renameTimer = null;
                const pending = pendingRename;
                pendingRename = null;
                if (pending) await sendRename(pending.id, pending.name, true);
            }
            const isBlank = blank(dto.projectJson);
            if (isBlank) await editor.loadDefault();
            else await editor.loadProjectJson(dto.id, dto.projectJson);
            editor.setTitle(dto.name);
            if (owner) {
                project = {id: dto.id, name: dto.name, savedUtc: dto.savedUtc, shareToken: dto.shareToken || null};
                autosave.start({id: dto.id, savedUtc: dto.savedUtc, dirty: isBlank});
            } else {
                project = null;
            }
        } catch (err) {
            if (previous) {
                project = previous;
                autosave.start({id: previous.id, savedUtc: previous.savedUtc, dirty: true});
            } else {
                project = null;
                gate.show('unreachable');
            }
            throw err;
        } finally {
            loading = false;
        }
    };

    // Rename `id`; a failure is notified, or only logged when `quiet`.
    const sendRename = async (id, name, quiet) => {
        if (!project || project.id !== id || project.name === name) return;
        try {
            await client.projects.rename(id, name);
            if (project && project.id === id) project.name = name;
        } catch (err) {
            if (quiet) console.warn('arcPortal: rename failed', err); // eslint-disable-line no-console
            else notify(friendlyError(err, t), 'error');
        }
    };

    const ownerResolver = (assetId, dataFormat) => client.assets.url(assetId, String(dataFormat).toLowerCase());

    const createDefault = async () => client.projects.create({
        name: t('arcPortal.project.untitled'),
        projectJson: editor.getDefaultProjectJson()
    });

    // The stale bar's Reload: the user chose to discard local changes, so unsaved state does not block it.
    async function reloadFromServer () {
        if (!project || busy) return;
        busy = true;
        try {
            const dto = await client.projects.get(project.id);
            await loadDto(dto, {owner: true});
        } catch (err) {
            notify(friendlyError(err, t), 'error');
        } finally {
            busy = false;
        }
    }

    // ----------------------------------------------------------------- start

    /** A refusal while starting: 401 signed out, 403 forbidden, 0 unreachable, else a message. */
    const startFailure = err => {
        const status = err && err.status;
        console.warn(`arcPortal: start failed: ${err && err.message} ${err && err.status} ${err && err.code} ${err && err.stack}`); // eslint-disable-line no-console
        if (status === 401) gate.show('signedOut');
        else if (status === 403) {
            halted = true;
            gate.show('forbidden');
        } else if (status === 0) gate.show('unreachable');
        else {
            notify(friendlyError(err, t), 'error');
            gate.show('unreachable'); // so Retry exists
        }
        return true; // the gate stays up
    };

    const enterView = async hash => {
        try {
            const dto = await client.views.get(hash.kind, hash.id);
            readOnly = true;
            editor.setReadOnly(true);
            editor.setAssetResolver((assetId, dataFormat) =>
                client.views.assetUrl(hash.kind, hash.id, assetId, String(dataFormat).toLowerCase()));
            await loadDto({id: dto.id || hash.id, name: dto.name, projectJson: dto.projectJson}, {owner: false});
            dialogs().showReadOnlyBanner(dto.name, t, {document: doc});
            gate.release();
            entered = true;
        } catch (err) {
            const status = err && err.status;
            if (status === 403 || status === 404) {
                halted = true;
                gate.show('viewDenied');
            }
            else startFailure(err);
        }
    };

    const resumeOwn = async () => {
        readOnly = false;
        editor.setReadOnly(false);
        editor.setAssetResolver(ownerResolver);
        let dto;
        try {
            dto = await client.projects.current();
        } catch (err) {
            if (err && err.status === 404 && err.code === 'noCurrentProject') dto = await createDefault();
            else throw err;
        }
        await loadDto(dto, {owner: true});
    };

    const runEnter = async () => {
        if (entered || disposed) return;
        try {
            gate.show('loading');
            const hash = parseHash(location.hash);
            if (hash.type === 'view') {
                await enterView(hash);
                return;
            }
            try {
                if (hash.type === 'share') {
                    let copied = null;
                    try {
                        readOnly = false;
                        editor.setReadOnly(false);
                        editor.setAssetResolver(ownerResolver);
                        copied = await client.projects.copyShared(hash.token);
                    } catch (err) {
                        const status = err && err.status;
                        if (status === 401 || status === 403 || status === 0) throw err;
                        notify(friendlyError(err, t), 'error');
                    }
                    if (copied) {
                        dropHash(history, location);
                        await loadDto(copied, {owner: true});
                        notify(t('arcPortal.copy.opened', {name: copied.name}), 'info');
                    }
                }
                if (!project) await resumeOwn();
                gate.release();
                entered = true;
            } catch (err) {
                startFailure(err);
            }
        } finally {
            enterPromise = null;
        }
    };

    // One start-up routing at a time; callers share the running one.
    const enter = () => {
        if (!enterPromise) enterPromise = runEnter();
        return enterPromise;
    };

    // ------------------------------------------------- sign-in state changes

    /** Look at the client's status after a refresh or a change; idempotent. */
    const evaluate = () => {
        if (disposed) return Promise.resolve();
        const status = client.status;
        if (!entered) {
            return status === 'signedIn' && !halted ? enter() : Promise.resolve();
        }
        if (status === 'signedOut') {
            expired = true;
            gate.show('expired');
        } else if (status === 'unreachable' && expired) {
            gate.show('expired'); // a failed "Try again": back to the expired gate
        } else if (status === 'signedIn' && expired) {
            expired = false;
            gate.hide();
            if (!readOnly) autosave.resume();
        }
        return Promise.resolve();
    };

    const refresh = async () => {
        await client.refresh();
        await evaluate();
    };

    const onVisibility = () => {
        if (doc && doc.visibilityState === 'visible') refresh();
    };
    const onPageShow = event => {
        if (event && event.persisted) refresh();
    };
    const onBeforeUnload = event => {
        if (!readOnly && autosave.isDirty()) {
            event.preventDefault();
            event.returnValue = '';
            return '';
        }
        return undefined;
    };

    // ---------------------------------------------------------------- actions

    const flushQuietly = async () => {
        try {
            await autosave.flush();
        } catch (e) {
            // a failed save is reported by autosave itself
        }
    };

    // After a flush, unsaved changes still pending (paused, stale, blocked, offline): do not leave the project.
    const unsavedBlocks = () => {
        if (!autosave.isDirty()) return false;
        notify(t('arcPortal.save.notSavedBlock'), 'warn');
        return true;
    };

    const newProject = async () => {
        if (readOnly || loading || busy) return;
        busy = true;
        try {
            await flushQuietly();
            if (unsavedBlocks()) return;
            const dto = await createDefault();
            await loadDto(dto, {owner: true});
        } catch (err) {
            if (err && (err.status === 401 || err.status === 403)) {
                expired = err.status === 401;
                gate.show(err.status === 401 ? 'expired' : 'forbidden');
            } else {
                notify(friendlyError(err, t), 'error');
            }
        } finally {
            busy = false;
        }
    };

    const openPicked = async item => {
        if (busy || loading) return;
        busy = true;
        try {
            if (project && item.id === project.id) return;
            await flushQuietly();
            if (unsavedBlocks()) return;
            await client.projects.setCurrent(item.id);
            const dto = await client.projects.get(item.id);
            await loadDto(dto, {owner: true});
        } catch (err) {
            notify(friendlyError(err, t), 'error');
        } finally {
            busy = false;
        }
    };

    const open = () => {
        if (readOnly || loading || busy) return null;
        return dialogs().openProjectPicker({client, t, friendlyError, document: doc, onPick: openPicked});
    };

    const share = async () => {
        if (readOnly || !project) return null;
        await flushQuietly();
        const target = project;
        return dialogs().openShareDialog({
            client,
            t,
            friendlyError,
            document: doc,
            project: target,
            editorUrl: editorUrl(),
            onChange: token => {
                target.shareToken = token;
            }
        });
    };

    editor.onProjectChanged(() => {
        if (loading || readOnly || !project) return;
        autosave.markDirty();
    });

    editor.onTitleChange(title => {
        if (loading || readOnly || !project) return;
        const name = String(title === null || title === undefined ? '' : title).trim().slice(0, NAME_MAX);
        if (!name) return;
        if (renameTimer !== null) timers.clearTimeout(renameTimer);
        const id = project.id;
        pendingRename = {id, name};
        renameTimer = timers.setTimeout(async () => {
            renameTimer = null;
            pendingRename = null;
            await sendRename(id, name, false);
        }, RENAME_DEBOUNCE_MS);
    });

    return {
        /** Refresh the sign-in state, then route. Never rejects. */
        async start () {
            if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', onVisibility);
            if (win && win.addEventListener) {
                win.addEventListener('pageshow', onPageShow);
                win.addEventListener('beforeunload', onBeforeUnload);
            }
            client.onChange(evaluate);
            await client.refresh();
            const status = client.status;
            if (status === 'signedOut' || status === 'unreachable') gate.show(status);
            else await evaluate();
        },
        newProject,
        open,
        share,
        refresh,
        /** The viewDenied gate's "Open my projects": leave the view link and resume the own project. */
        async openMine () {
            if (busy) return;
            busy = true;
            try {
                dropHash(history, location);
                entered = false;
                halted = false;
                readOnly = false;
                dialogs().hideReadOnlyBanner();
                await enter();
            } finally {
                busy = false;
            }
        },
        getProject: () => (project ? Object.assign({}, project) : null),
        isReadOnly: () => readOnly,
        autosave,
        dispose () {
            disposed = true;
            autosave.stop();
            if (renameTimer !== null) timers.clearTimeout(renameTimer);
            if (doc && doc.removeEventListener) doc.removeEventListener('visibilitychange', onVisibility);
            if (win && win.removeEventListener) {
                win.removeEventListener('pageshow', onPageShow);
                win.removeEventListener('beforeunload', onBeforeUnload);
            }
        }
    };
};

module.exports = {RENAME_DEBOUNCE_MS, createProjectSession};
