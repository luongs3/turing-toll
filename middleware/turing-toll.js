'use strict';
const { verify } = require('../lib/tokens');
module.exports = function turingToll({ pubkey }) {
  return function (req, res, next) {
    const token = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const result = verify(token, pubkey);
    if (!result.valid) return res.status(401).json({ error: 'turing_toll_denied', reason: result.reason });
    req.turingToll = result.payload;
    next();
  };
};
