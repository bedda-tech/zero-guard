// ReDoS demonstration. A regex taken from OWASP's ReDoS page (a widely copied "email" pattern with nested quantifiers) vs zero-guard's email check.
// The regex runs in a worker so it can be killed; the parent measures how long it ran.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { email } from '../src/index.js';

const EVIL = /^([a-zA-Z0-9])(([\-.]|[_]+)?([a-zA-Z0-9]+))*(@){1}[a-z0-9]+[.]{1}(([a-z]{2,3})|([a-z]{2,3}[.]{1}[a-z]{2,3}))$/;
if (!isMainThread) { const t = process.hrtime.bigint(); const r = EVIL.test(workerData); parentPort.postMessage({ result: r, ms: Number(process.hrtime.bigint() - t) / 1e6 }); process.exit(0); }

const attack = (n) => 'a'.repeat(n) + '!';
const runRegex = (input, limitMs) => new Promise((resolve) => {
  const t = Date.now(); const w = new Worker(new URL(import.meta.url), { workerData: input });
  const timer = setTimeout(() => { w.terminate(); resolve({ finished: false, ms: Date.now() - t }); }, limitMs);
  w.on('message', (m) => { clearTimeout(timer); resolve({ finished: true, ...m }); });
});
const rows = [];
for (const n of [20, 22, 24, 26, 28, 30]) {
  const a = attack(n); const r = await runRegex(a, 20000);
  const t = process.hrtime.bigint(); for (let i = 0; i < 1000; i++) email(a); const us = Number(process.hrtime.bigint() - t) / 1e3 / 1000;
  rows.push({ chars: n + 1, regexMs: Math.round(r.ms), regexFinished: r.finished, zeroGuardMicroseconds: +us.toFixed(2), sameAnswer: r.finished ? r.result === email(a) : null });
}
const big = attack(4095); // 4096 bytes
const r = await runRegex(big, 10000);
let t = process.hrtime.bigint(); const N = 20000; let v; for (let i = 0; i < N; i++) v = email(big); const us = Number(process.hrtime.bigint() - t) / 1e3 / N;
const out = { regex: String(EVIL), source: 'OWASP Regular expression Denial of Service (ReDoS) page, "evil email regex"', node: process.version, growth: rows,
  fourKB: { bytes: big.length, regexFinished: r.finished, regexKilledAfterMs: Math.round(r.ms), zeroGuardResult: v, zeroGuardMicrosecondsPerCall: +us.toFixed(2) } };
console.log(JSON.stringify(out, null, 2)); writeFileSync(new URL('../receipts/redos.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
process.exit(0);
