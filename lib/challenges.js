'use strict';

const crypto = require('node:crypto');

function rng(seed) {
  let n = (Number(seed) >>> 0) || 1;
  return () => ((n = (n * 1664525 + 1013904223) >>> 0) / 0x100000000);
}
function int(r, min, max) { return min + Math.floor(r() * (max - min + 1)); }
function pick(r, a) { return a[Math.floor(r() * a.length)]; }
function isoDay(date) { return date.toISOString().slice(0, 10); }
function chainEncode(value, steps) {
  let v = value;
  for (const step of steps) {
    if (step === 'base64') v = Buffer.from(v, 'utf8').toString('base64');
    if (step === 'hex') v = Buffer.from(v, 'utf8').toString('hex');
    if (step === 'reverse') v = [...v].reverse().join('');
  }
  return v;
}
function decodeChain(r) {
  const answer = crypto.createHash('sha256').update(String(r())).digest('hex').slice(0, 12);
  const choices = ['base64', 'hex', 'reverse'];
  const steps = Array.from({ length: int(r, 3, 5) }, () => pick(r, choices));
  const encoded = chainEncode(answer, steps);
  return { prompt: `Decode this value by applying these operations in order: ${steps.slice().reverse().join(' → ')}. Return only the final text.\n\n${encoded}`, answer };
}
function jsonPath(r) {
  const rows = Array.from({ length: int(r, 12, 24) }, (_, i) => ({
    id: i + 1, tier: pick(r, ['free', 'pro', 'team']), price: int(r, 4, 99), meta: { region: pick(r, ['apac', 'eu', 'us']) }
  }));
  const answer = String(rows.filter(x => x.tier === 'pro').reduce((n, x) => n + x.price, 0));
  return { prompt: `Given this JSON, return the sum of all price values where tier is "pro". Return only the integer.\n\n${JSON.stringify({ catalog: { items: rows } })}`, answer };
}
function codeEval(r) {
  const a = int(r, 3, 30), b = int(r, 2, 12), c = int(r, 1, 9);
  const snippets = [
    { code: `let x=${a}; for(let i=0;i<${b};i++) x=(x*${c}+i)%97; console.log(x);`, answer: (() => { let x=a; for(let i=0;i<b;i++) x=(x*c+i)%97; return x; })() },
    { code: `print(sum((i * ${c}) % ${b + 7} for i in range(${a})))`, answer: Array.from({ length:a }, (_,i)=>(i*c)%(b+7)).reduce((x,y)=>x+y,0) }
  ];
  const s = pick(r, snippets);
  return { prompt: `What does this deterministic ${s.code.startsWith('print') ? 'Python' : 'JavaScript'} program print? Return only the output.\n\n${s.code}`, answer: String(s.answer) };
}
function protocol(r) {
  const seed = crypto.createHash('sha256').update(String(r())).digest('hex');
  const keys = [seed.slice(0, 8), seed.slice(8, 16), seed.slice(16, 24)];
  const answers = keys.map((key, i) => crypto.createHash('sha256').update(`${key}:${i}`).digest('hex').slice(0, 10));
  return {
    prompt: `Protocol challenge: solve step 1. SHA-256 the exact text "${keys[0]}:0" and return its first 10 lowercase hex characters. The answer unlocks the next step.`,
    answer: answers[0],
    protocol: { keys, answers, step: 0 }
  };
}
function regexExtract(r) {
  const base = Date.UTC(2024, int(r, 0, 10), int(r, 1, 20));
  const dates = Array.from({ length: int(r, 14, 25) }, (_, i) => {
    const d = new Date(base + i * 86400000);
    return isoDay(d);
  });
  const noise = Array.from({ length: dates.length }, () => pick(r, ['alpha', 'delta', 'vector', 'orbit']));
  const haystack = dates.map((d, i) => `${noise[i]}=${d}`).join(' | ');
  const answer = dates.filter(d => new Date(`${d}T00:00:00Z`).getUTCDay() === 2).join(',');
  return { prompt: `Return all ISO dates in this text that fall on a Tuesday, comma-separated with no spaces (or empty if none).\n\n${haystack}`, answer };
}
const makers = { 'decode-chain': decodeChain, 'json-path': jsonPath, 'code-eval': codeEval, protocol, 'regex-extract': regexExtract };
function generate(kind, seed = Date.now()) {
  if (!makers[kind]) throw new Error(`Unknown challenge kind: ${kind}`);
  const challenge = makers[kind](rng(seed));
  return { kind, seed, ...challenge };
}
function kinds() { return Object.keys(makers); }
function protocolNext(challenge, answer) {
  const p = challenge.protocol;
  if (!p || answer !== p.answers[p.step]) return null;
  if (p.step === 2) return { done: true };
  p.step += 1;
  return { done: false, prompt: `Protocol step ${p.step + 1}: SHA-256 the exact text "${p.keys[p.step]}:${p.step}" and return its first 10 lowercase hex characters.`, answer: p.answers[p.step] };
}
function pastDeadline(challenge, now = Date.now()) { return now - challenge.issued_at > challenge.deadline_ms; }
module.exports = { generate, kinds, protocolNext, pastDeadline };
