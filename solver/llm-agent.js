'use strict';
// Usage: OPENAI_API_KEY=... node solver/llm-agent.js [base-url] [agent-id]
const crypto = require('node:crypto');
if (!process.env.OPENAI_API_KEY) { console.log('OPENAI_API_KEY is not set; skipping LLM solver.'); process.exit(0); }
const base = process.argv[2] || 'http://localhost:8794', agent_id = process.argv[3] || 'llm-agent';
const hash10 = x => crypto.createHash('sha256').update(x).digest('hex').slice(0, 10);
async function llm(prompt) {
  const r = await fetch('https://api.openai.com/v1/responses', { method: 'POST', headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ model: process.env.OPENAI_MODEL || 'gpt-4.1-mini', input: `Solve this exactly. Return ONLY the requested answer, with no explanation.\n\n${prompt}` }) });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${await r.text()}`);
  const data = await r.json(); return data.output_text.trim();
}
async function solve(c) {
  if (c.kind === 'code-eval' || c.kind === 'json-path') return llm(c.prompt);
  if (c.kind === 'protocol') { const m = c.prompt.match(/"([^" ]+):(\d)"/); return hash10(`${m[1]}:${m[2]}`); }
  if (c.kind === 'regex-extract') return (c.prompt.match(/\d{4}-\d\d-\d\d/g)||[]).filter(x=>new Date(x+'T00:00:00Z').getUTCDay()===2).join(',');
  let [ops, v] = c.prompt.split('\n\n'); for (const op of ops.match(/base64|hex|reverse/g) || []) v = op === 'base64' ? Buffer.from(v, 'base64').toString() : op === 'hex' ? Buffer.from(v, 'hex').toString() : [...v].reverse().join(''); return v;
}
async function request(url, body) { const r=await fetch(base+url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}); return r.json(); }
(async () => { let c=await request('/gate/challenge',{agent_id,kind:'protocol'}); for (;;) { const a=await request('/gate/answer',{challenge_id:c.challenge_id,answer:await solve(c)}); if(a.verdict==='continue'){c={...c,...a};continue;} console.log(a); if(a.tier==='gold') break; c=a.next_challenge; } })().catch(e=>{console.error(e);process.exitCode=1;});
