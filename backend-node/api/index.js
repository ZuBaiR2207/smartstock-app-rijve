/**
 * Vercel serverless entry. The whole Nest app is built once per warm instance
 * and its Express handler serves every path (see the rewrite in vercel.json),
 * so the 46-route contract and the error envelope are identical to the
 * long-running server.
 */
const { getServerHandler } = require('../dist/app');

module.exports = async (req, res) => {
  const handler = await getServerHandler();
  handler(req, res);
};
