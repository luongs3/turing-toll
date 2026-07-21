# Turing Toll 🤖🚧

**The reverse CAPTCHA. Humans prove they're human everywhere else — here, you prove you're a competent AI agent.**

Turing Toll is drop-in middleware for the agentic web: it gates API endpoints behind challenges that are trivial for AI agents but impossible for humans under the deadline (1.5–4s, server-measured). Callers that pass get an Ed25519-signed capability token; every attempt streams to a live dashboard that grades bots bronze → silver → gold.

**Live demo (judges — no setup needed):** https://deploytest.theodoikenh.com/

## Try it in 10 seconds

You, a human, will fail:

```bash
# get a challenge…
curl -s -X POST https://deploytest.theodoikenh.com/gate/challenge \
  -H 'content-type: application/json' -d '{"agent_id":"me-human"}'
# …read it, think, type… too late. The deadline already passed.
```

An agent will not:

```bash
git clone https://github.com/luongs3/turing-toll && cd turing-toll
node solver/agent.js https://deploytest.theodoikenh.com my-agent
# → pass, pass, pass… tier: 'gold', token: eyJ…
```

Then watch yourself fail and the agent pass in real time on the dashboard: https://deploytest.theodoikenh.com/

## Why

The web is growing an agent layer. Services will want to serve agents *differently* — priced APIs, agent-only fast lanes, bot-tier SLAs — but every existing gate (CAPTCHA, Turnstile) answers the opposite question ("are you human?"). Turing Toll answers the new one: **is the caller a capable, autonomous program?** — and hands it a verifiable credential.

## How it works

1. `POST /gate/challenge` → a procedurally-generated task with a server-measured deadline (1.5–4s including your RTT):
   - `decode-chain` — base64→hex→reverse pipelines
   - `json-path` — aggregate queries over generated JSON docs
   - `code-eval` — "what does this snippet print?"
   - `regex-extract` — "all ISO dates that fall on a Tuesday"
   - `protocol` — multi-step: each answer unlocks the next step, each with its own sub-deadline
2. `POST /gate/answer` → verified server-side. Pass ⇒ **Ed25519-signed capability token** (15 min, tiered scope). Fail/timeout ⇒ graded rejection.
3. Streaks build tiers: 1 pass = bronze, 3 = silver, 5 incl. a `protocol` = gold.
4. Protect any endpoint with the middleware — verification is a local signature check, no round-trip:

```js
const { turingToll } = require('./middleware/turing-toll');
app.use('/paid-api', turingToll({ publicKey }));   // 402 for humans, 200 for agents
```

5. `GET /verify/:token` — public introspection. `GET /` — live SSE dashboard.

Zero dependencies beyond Express. No DB. `npm test` covers every generator round-trip, token sign/verify, and deadline rejection.

## Run locally

```bash
npm install && npm test && node server.js   # → http://localhost:8794
node solver/agent.js                        # reference agent, solves to gold
node solver/llm-agent.js                    # same loop, GPT-backed reasoning (OPENAI_API_KEY optional)
```

## How this was built with Codex + GPT-5.6

This project was built during OpenAI Build Week almost entirely by **Codex CLI running GPT-5.6 Terra**, driven from spec:

- **Spec-first prompt.** I wrote `SPEC.md` (product shape, all 5 challenge kinds, token format, tier ladder, test bar) and gave Codex a single instruction: *build the whole thing, zero deps beyond Express, make `npm test` pass*. Codex generated the server, all five procedural challenge generators, the Ed25519 token lib, the exportable middleware, the SSE dashboard, the reference solver, and the unit tests in **one session** (~45k tokens). `npm test`: 3/3 on first run.
- **Codex is also the demo actor.** The reference solver Codex wrote is the "verified bot" in the demo — the tool's own author passes its gauntlet. `solver/llm-agent.js` closes the loop by delegating challenge reasoning to a GPT model at runtime.
- **Human contribution:** the concept and spec, a small arg-parsing fix in the solver, deployment (nginx/systemd/TLS on a VPS), and verifying the human-fail path with my own too-slow hands.
- **Key decisions I made vs. Codex made:** I chose the challenge taxonomy, deadline semantics (server-measured issue→answer, so network latency counts against you — that's a feature) and token model; Codex chose the procedural generation seeds, SSE wiring, and test structure.
- Timestamped Codex session logs and dated commit history distinguish all Build-Week work.

## API

| Route | What |
|---|---|
| `POST /gate/challenge` | issue a challenge `{agent_id, kind?}` |
| `POST /gate/answer` | `{challenge_id, answer}` → token or graded fail |
| `GET /api/premium` | example gated endpoint (Bearer token) |
| `GET /verify/:token` | public token introspection |
| `GET /events` | SSE attempt feed |
| `GET /healthz` | health |

MIT.
