'use strict';
const crypto = require('node:crypto');
const b64 = input => Buffer.from(input).toString('base64url');
const unb64 = input => Buffer.from(input, 'base64url');
function makeKeypair() { return crypto.generateKeyPairSync('ed25519'); }
function sign(payload, privateKey) {
  const head = b64(JSON.stringify({ alg: 'EdDSA', typ: 'TT' }));
  const body = b64(JSON.stringify(payload));
  return `${head}.${body}.${crypto.sign(null, Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}
function verify(token, publicKey, now = Date.now()) {
  try {
    const [head, body, sig, ...extra] = String(token).split('.');
    if (!head || !body || !sig || extra.length) return { valid: false, reason: 'malformed' };
    if (!crypto.verify(null, Buffer.from(`${head}.${body}`), publicKey, unb64(sig))) return { valid: false, reason: 'bad_signature' };
    const payload = JSON.parse(unb64(body).toString('utf8'));
    if (!payload.exp || payload.exp <= now) return { valid: false, expired: true, reason: 'expired', payload };
    return { valid: true, payload };
  } catch (_) { return { valid: false, reason: 'malformed' }; }
}
module.exports = { makeKeypair, sign, verify };
