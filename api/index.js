/**
 * Vercel serverless entry for the whole-application deployment: one project
 * serves the React site (static) and the API (this function) from a single
 * origin, so the browser needs no CORS handshake and no API base URL — the
 * frontend simply calls `/api/...`.
 *
 * A boot failure (a missing environment variable, for example) must not be an
 * opaque FUNCTION_INVOCATION_FAILED, so the reason is reported in the response
 * and in the logs.
 */
const { getServerHandler } = require('../backend-node/dist/app');

let failure = null;

module.exports = async (req, res) => {
  let handler;
  try {
    handler = await getServerHandler();
  } catch (error) {
    failure ??= error;
    console.error('API failed to start:', failure?.stack ?? failure);
    res.statusCode = 500;
    res.setHeader('content-type', 'application/json');
    res.end(
      JSON.stringify({
        status: 500,
        error: 'Internal Server Error',
        message: `API failed to start: ${failure?.message ?? String(failure)}`,
      }),
    );
    return;
  }
  handler(req, res);
};
