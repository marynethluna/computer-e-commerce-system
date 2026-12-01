/** Business-rule error – `status` becomes the HTTP status (middleware/errorHandler.js), the message is shown as-is. */
export class OrderError extends Error {
  name = 'OrderError';
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}
