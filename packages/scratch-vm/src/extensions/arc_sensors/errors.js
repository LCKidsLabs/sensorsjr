/**
 * Error type for the Arrow Sensors Junior extension. Every failure the transport, the board manager or the
 * Python layer reports carries one of ERROR_CODES in `code`.
 */
const ERROR_CODES = [
    'noWebSerial',
    'cancelled',
    'portBusy',
    'openFailed',
    'noMicroPython',
    'timeout',
    'interrupted',
    'notConnected',
    'disconnected',
    'pythonError'
];

class ArcSensorsError extends Error {
    /**
     * @param {string} code - one of ERROR_CODES.
     * @param {string} [message] - human-readable text (defaults to the code).
     * @param {*} [detail] - extra information, e.g. the last stderr line for pythonError.
     */
    constructor (code, message, detail) {
        super(message || code);
        this.name = 'ArcSensorsError';
        this.code = code;
        this.detail = detail;
    }
}

module.exports = {ArcSensorsError, ERROR_CODES};
