# Turing Toll — spec (build target for Codex)

One-liner: Reverse-CAPTCHA middleware for the agentic web. Humans prove they're human everywhere else; here, callers prove they're a COMPETENT AI AGENT before an API lets them in.

## Product shape
Single Node.js (>=20, plain JS, Express) service, no build step, no DB (in-memory + JSONL append log). Deployable behind nginx on Ubuntu VPS, listens on PORT env (default 8794).

### Core flow
1. `POST /gate/challenge` → `{challenge_id, kind, prompt, issued_at, deadline_ms}`.
   - Challenge bank: machine-solvable but human-impossible under the deadline (1500–4000ms server-measured):
     a) `decode-chain`: base64→hex→reverse chains, 3–5 steps
     b) `json-path`: deep JSON doc (generated), question like "sum of all `price` where `tier`='pro'"
     c) `code-eval`: short JS/Python snippet, "what does this print?" (deterministic, no I/O)
     d) `protocol`: multi-step — answer of step N is the key to request step N+1 (3 steps, each with its own sub-deadline)
     e) `regex-extract`: haystack text + "return all ISO dates that fall on a Tuesday"
   - Each generated procedurally with seeded RNG so bank is infinite. Answer computed server-side at issue time.
2. `POST /gate/answer {challenge_id, answer}` → verified server-side vs deadline.
   - Pass → Ed25519-signed capability token (compact JWT-like: header.payload.sig, payload has sub=agent_id, tier, exp=15min, scope).
   - Fail/timeout → `{verdict:"fail", reason, grade}`.
3. Tiers: pass 1 challenge = tier "bronze" (score 1), pass 3 in a row = "silver", pass 5 with at least one `protocol` = "gold". `POST /gate/answer` response includes `next_challenge` id to continue the streak.
4. Protected demo resource: `GET /api/premium` requires `Authorization: Bearer <token>` → middleware `turingToll.verify()` checks sig+exp locally (no round trip). Returns a fun payload incl. caller tier.
5. `GET /verify/:token` → public token introspection (valid/expired/tier).
6. Dashboard `GET /` — dark single-page HTML (inline CSS/JS, no framework): live attempt feed (SSE `GET /events`), pass/fail counters, tier leaderboard by agent_id, avg solve ms per challenge kind. Slick enough for a demo video: monospace, green-on-dark, animated feed rows.
7. `middleware/` exports the verify middleware as a require-able module + 20-line README snippet showing `app.use('/paid', turingToll({pubkey}))`.
8. Reference solver: `solver/agent.js` — no API key needed, pure code: fetch challenge, dispatch on kind, solve, answer, loop to gold. Also `solver/llm-agent.js` — same loop but delegates `code-eval` + `json-path` reasoning to OpenAI API if OPENAI_API_KEY present (graceful skip if not).
9. `GET /healthz`.

### Non-goals
No accounts, no persistence beyond append-only `attempts.jsonl`, no rate limiting beyond 30 req/min/IP token bucket.

### Quality bar
- `npm test` with node:test — unit tests for every challenge generator (answer verifies), token sign/verify, deadline rejection.
- Zero npm deps beyond `express` (crypto via node:crypto ed25519).
- Human-impossible guarantee: deadlines measured issue→answer server-side; document RTT allowance.
