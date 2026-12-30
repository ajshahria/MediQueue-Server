class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const notFound = (what = 'Page') => new ApiError(404, 'not_found', `${what} not found.`);
const forbidden = (message = 'You do not have access to this.') => new ApiError(403, 'forbidden', message);
const conflict = (code, message) => new ApiError(409, code, message);

// Express recognises an error handler by its four arguments.
// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
    return res.status(400).json({ error: { code: 'invalid_input', message: 'The request could not be read.' } });
  }
  console.error(error);
  return res.status(500).json({ error: { code: 'server_error', message: 'Something went wrong. Please try again.' } });
}

module.exports = { ApiError, notFound, forbidden, conflict, errorHandler };
