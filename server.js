'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { generate, kinds, protocolNext, pastDeadline } = require('./lib/challenges');
const { makeKeypair, sign, verify } = require('./lib/tokens');
const turingToll = require('./middleware/turing-toll');

const app = express();
app.use(express.json({ limit: '100kb' }));
const keypair = makeKeypair();
const challenges = new Map(), agents = new Map(), events = new Set(), buckets = new Map();
const logPath = path.join(__dirname, 'attempts.jsonl');
function id() { return crypto.randomUUID(); }
function allowed(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown', now = Date.now();
  let b = buckets.get(ip) || { tokens: 30, at: now };
  b.tokens = Math.min(30, b.tokens + (now - b.at) / 2000); b.at = now; buckets.set(ip, b);
  if (b.tokens < 1) return res.status(429).json({ error: 'rate_limited' });
  b.tokens--; next();
}
app.use(allowed);
function emit(data) { const line = `data: ${JSON.stringify(data)}\n\n`; for (const res of events) res.write(line); }
function publicChallenge(record) { const { id: challenge_id, kind, prompt, issued_at, deadline_ms } = record; return { challenge_id, kind, prompt, issued_at, deadline_ms }; }
function issue(kind, agent_id = 'anonymous') {
  const item = generate(kind, crypto.randomBytes(4).readUInt32BE());
  const now = Date.now();
  const record = { id: id(), agent_id, ...item, issued_at: now, deadline_ms: 1500 + crypto.randomInt(2501) };
  challenges.set(record.id, record); return record;
}
app.post('/gate/challenge', (req, res) => {
  const agent_id = String(req.body?.agent_id || 'anonymous').slice(0, 80);
  const wanted = req.body?.kind;
  const kind = wanted && kinds().includes(wanted) ? wanted : kinds()[crypto.randomInt(kinds().length)];
  res.json(publicChallenge(issue(kind, agent_id)));
});
app.post('/gate/answer', (req, res) => {
  const record = challenges.get(req.body?.challenge_id);
  const now = Date.now();
  if (!record) return res.status(404).json({ verdict: 'fail', reason: 'unknown_challenge', grade: 0 });
  const solve_ms = now - record.issued_at;
  let success = !pastDeadline(record, now) && String(req.body?.answer ?? '') === String(record.answer);
  let reason = success ? undefined : (pastDeadline(record, now) ? 'deadline_exceeded' : 'incorrect_answer');
  if (success && record.kind === 'protocol') {
    const next = protocolNext(record, String(req.body.answer));
    if (!next) { success = false; reason = 'incorrect_answer'; }
    else if (!next.done) { record.answer = next.answer; return res.json({ verdict: 'continue', challenge_id: record.id, kind: record.kind, prompt: next.prompt, deadline_ms: record.deadline_ms, step: record.protocol.step + 1 }); }
  }
  challenges.delete(record.id);
  const state = agents.get(record.agent_id) || { streak: 0, protocol: false, score: 0 };
  if (success) { state.streak++; state.score++; if (record.kind === 'protocol') state.protocol = true; }
  else { state.streak = 0; state.protocol = false; }
  let tier = state.streak >= 5 && state.protocol ? 'gold' : state.streak >= 3 ? 'silver' : state.streak >= 1 ? 'bronze' : 'none';
  agents.set(record.agent_id, state);
  const attempt = { at: new Date(now).toISOString(), agent_id: record.agent_id, kind: record.kind, verdict: success ? 'pass' : 'fail', reason, solve_ms, tier, grade: success ? 1 : 0 };
  fs.appendFile(logPath, JSON.stringify(attempt) + '\n', () => {}); emit(attempt);
  if (!success) return res.status(400).json(attempt);
  const payload = { sub: record.agent_id, tier, score: state.score, scope: ['premium:read'], exp: now + 15 * 60 * 1000 };
  const token = sign(payload, keypair.privateKey);
  const next_challenge = publicChallenge(issue(kinds()[crypto.randomInt(kinds().length)], record.agent_id));
  res.json({ verdict: 'pass', grade: 1, tier, token, next_challenge });
});
app.get('/api/premium', turingToll({ pubkey: keypair.publicKey }), (req, res) => res.json({ message: 'The robot bar is open. Your first synthetic espresso is on the house.', caller: req.turingToll.sub, tier: req.turingToll.tier }));
app.get('/verify/:token', (req, res) => { const result = verify(req.params.token, keypair.publicKey); res.json({ valid: result.valid, expired: !!result.expired, tier: result.payload?.tier || null, sub: result.payload?.sub || null }); });
app.get('/events', (req, res) => { res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.write(': connected\n\n'); try { const tail = fs.readFileSync(logPath, 'utf8').trim().split('\n').slice(-40); for (const line of tail) if (line) res.write(`data: ${line}\n\n`); } catch (_) {} events.add(res); req.on('close', () => events.delete(res)); });
app.get('/healthz', (_req, res) => res.json({ ok: true }));
app.get('/', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
if (require.main === module) app.listen(process.env.PORT || 8794, () => console.log(`Turing Toll listening on ${process.env.PORT || 8794}`));
module.exports = { app, issue, challenges, keypair };
