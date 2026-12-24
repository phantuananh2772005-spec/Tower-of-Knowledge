const { isIP } = require('node:net');

// The live site sits behind Cloudflare, so req.ip is the proxy's address there and every visitor would share
// one attempt counter. Cloudflare writes the visitor's address in CF-Connecting-IP itself, replacing any value
// the visitor sends. X-Forwarded-For is not used: visitors can prepend their own values to it.
function clientIp(req) {
  const visitor = process.env.NODE_ENV === 'production' ? req.get('cf-connecting-ip') : null;
  return visitor && isIP(visitor) ? visitor : req.ip;
}

module.exports = { clientIp };
