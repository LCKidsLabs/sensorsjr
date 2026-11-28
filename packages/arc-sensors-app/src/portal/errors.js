/*
 * Portal error codes -> friendly, translated messages (keys arcPortal.error.<code>).
 */
const CODES = [
    'assetTooLarge', 'assetQuotaReached', 'assetHashMismatch', 'assetTypeNotAllowed',
    'projectTooLarge', 'projectLimitReached', 'shareNotFound', 'invalidProjectJson',
    'thumbnailTooLarge', 'thumbnailNotPng'
];

const errorKey = err => {
    if (err && err.status === 0) return 'arcPortal.error.network';
    if (err && typeof err.code === 'string' && CODES.indexOf(err.code) !== -1) return `arcPortal.error.${err.code}`;
    return 'arcPortal.error.unknown';
};

const friendlyError = (err, t) => t(errorKey(err));

module.exports = {CODES, errorKey, friendlyError};
