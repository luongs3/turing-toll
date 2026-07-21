'use strict';
// Usage: node solver/agent.js [--base <url>] [base-url] [agent-id]
const crypto = require('node:crypto');
const argv = process.argv.slice(2).filter((a, i, arr) => a !== '--base' && arr[i - 1] !== '--base');
const flagBase = process.argv[process.argv.indexOf('--base') + 1];
const base = (process.argv.includes('--base') ? flagBase : argv[0]) || 'http://localhost:8794';
const agent_id = (process.argv.includes('--base') ? argv[0] : argv[1]) || 'reference-solver';
const hash10 = x => crypto.createHash('sha256').update(x).digest('hex').slice(0, 10);
function solve(c) {
  if (c.kind === 'decode-chain') { let [ops, v] = c.prompt.split('\n\n'); for (const op of ops.match(/base64|hex|reverse/g) || []) { if (op === 'base64') v = Buffer.from(v, 'base64').toString(); else if (op === 'hex') v = Buffer.from(v, 'hex').toString(); else v = [...v].reverse().join(''); } return v; }
  if (c.kind === 'json-path') { const d = JSON.parse(c.prompt.split('\n\n')[1]); return String(d.catalog.items.filter(x=>x.tier==='pro').reduce((n,x)=>n+x.price,0)); }
  if (c.kind === 'code-eval') { const s=c.prompt.split('\n\n')[1]; if (s.startsWith('print')) { const [,a,c,m,n]=s.match(/i \* (\d+)\) % (\d+).*range\((\d+)\)/) || []; return String(Array.from({length:+n},(_,i)=>(i*(+a))%(+c)).reduce((x,y)=>x+y,0)); } let [,x,n,m]=s.match(/x=(\d+).*i<(\d+).*x\*([\d]+)/) || []; for(let i=0;i<+n;i++)x=(x*(+m)+i)%97; return String(x); }
  if (c.kind === 'regex-extract') return (c.prompt.match(/\d{4}-\d\d-\d\d/g)||[]).filter(x=>new Date(x+'T00:00:00Z').getUTCDay()===2).join(',');
  if (c.kind === 'protocol') { const m=c.prompt.match(/"([^" ]+):(\d)"/); return hash10(`${m[1]}:${m[2]}`); }
}
async function json(url, options) { const r=await fetch(base+url,options); return r.json(); }
(async () => { let c=await json('/gate/challenge',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({agent_id,kind:'protocol'})}); for (;;) { let a=await json('/gate/answer',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challenge_id:c.challenge_id,answer:solve(c)})}); if(a.verdict==='continue'){c={...c,...a};continue;} console.log(a); if(a.tier==='gold')break; c=a.next_challenge; } })().catch(e=>{console.error(e);process.exitCode=1;});
