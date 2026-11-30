/**
 * Vercel serverless entry for the whole-application deployment: one project
 * serves the React site (static) and the API (this function) from a single
 * origin, so the browser needs no CORS handshake and no API base URL — the
 * frontend simply calls `/api/...`.
 */
const { getServerHandler } = require('../backend-node/dist/app');

module.exports = async (req, res) => {
  const handler = await getServerHandler();
  handler(req, res);
};
