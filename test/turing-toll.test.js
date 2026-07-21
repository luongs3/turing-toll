'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { generate, kinds, protocolNext, pastDeadline } = require('../lib/challenges');
const { makeKeypair, sign, verify } = require('../lib/tokens');

test('every seeded generator produces a stable answer', () => {
  for (const kind of kinds()) {
    const one = generate(kind, 123456), two = generate(kind, 123456);
    assert.equal(one.answer, two.answer, kind);
    assert.equal(one.prompt, two.prompt, kind);
    if (kind === 'protocol') {
      for (let i = 0; i < 3; i++) {
        const next = protocolNext(one, one.answer);
        if (!next.done) one.answer = next.answer;
      }
    }
  }
});
test('ed25519 tokens sign and verify, including expiry', () => {
  const keys = makeKeypair();
  const token = sign({ sub: 'agent', tier: 'gold', exp: Date.now() + 5000 }, keys.privateKey);
  assert.equal(verify(token, keys.publicKey).valid, true);
  assert.equal(verify(token, keys.publicKey, Date.now() + 6000).reason, 'expired');
  assert.equal(verify(token + 'oops', keys.publicKey).valid, false);
});
test('deadline rejection is measured from issue time', () => {
  const c = { issued_at: 10_000, deadline_ms: 1500 };
  assert.equal(pastDeadline(c, 11_500), false);
  assert.equal(pastDeadline(c, 11_501), true);
});
