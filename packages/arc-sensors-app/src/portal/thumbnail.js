/*
 * Project thumbnail: at most once per 60 s, after a successful save. Failures are only logged.
 *   requestSnapshot(cb)  cb(pngDataUri), the editor's stage snapshot
 *   scaleDown(dataUri)   optional Promise<dataUri> that redraws at half size (default uses a canvas)
 */
const MIN_INTERVAL_MS = 60000;
const MAX_BYTES = 256 * 1024;

const dataUriToBytes = dataUri => {
    const comma = String(dataUri).indexOf(',');
    const binary = atob(String(dataUri).slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
};

/** Browser half-size redraw. Not unit tested. */
const canvasScaleDown = (dataUri, doc) => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
        const canvas = (doc || document).createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width / 2));
        canvas.height = Math.max(1, Math.round(image.height / 2));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('thumbnail decode failed'));
    image.src = dataUri;
});

const createThumbnailer = ({client, requestSnapshot, now, scaleDown, log}) => {
    const clock = now || Date.now;
    const warn = log || (e => console.warn('thumbnail', e)); // eslint-disable-line no-console
    let last = -Infinity;
    let busy = false;

    const snapshot = () => new Promise(resolve => requestSnapshot(resolve));

    return {
        /** Upload a thumbnail for `projectId` unless one went up in the last 60 s. Never rejects. */
        async maybeUpload (projectId) {
            if (busy || clock() - last < MIN_INTERVAL_MS) return false;
            busy = true;
            last = clock();
            try {
                let uri = await snapshot();
                if (!uri) throw new Error('no snapshot available');
                let bytes = dataUriToBytes(uri);
                if (bytes.length > MAX_BYTES) {
                    uri = await (scaleDown || canvasScaleDown)(uri);
                    bytes = dataUriToBytes(uri);
                }
                await client.projects.putThumbnail(projectId, bytes);
                return true;
            } catch (e) {
                warn(e);
                return false;
            } finally {
                busy = false;
            }
        }
    };
};

module.exports = {MIN_INTERVAL_MS, MAX_BYTES, dataUriToBytes, createThumbnailer};
