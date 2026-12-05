// One error type for every failure the API reports on purpose. The error handler
// turns it into { error: { code, message, details? } } with a safe HTTP status.

export class AppError extends Error {
  /**
   * @param {number} status   HTTP status code
   * @param {string} code     Stable machine-readable code (clients may switch on it)
   * @param {string} message  Safe, human-readable message (never contains secrets)
   * @param {object} [details] Optional safe extra information
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
