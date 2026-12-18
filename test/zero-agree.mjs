// Runs sampled inputs through zerolang's own interpreter (`zero trace`) and through V8, and compares the i32 results.
// Usage: node test/zero-agree.mjs [perClass=75]
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { modules } from '../src/embedded.js';
import { load } from '../src/core.js';
import { suites } from './suites.mjs';
const run = promisify(execFile);
const ZERO = process.env.ZERO ?? `${homedir()}/zero-cli/zero`;
const per = Number(process.argv[2] ?? 75);
let s = 7; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const g = { rnd, int: (n) => Math.floor(rnd() * n), pick: (a) => a[Math.floor(rnd() * a.length)] };
const enc = new TextEncoder();
const report = {};
for (const [name, suite] of Object.entries(suites)) {
  const modName = suite.module ?? name; const m = load(modules[modName]);
  const pos = [], neg = [];
  for (let k = 0; k < 20000 && (pos.length < per || neg.length < per); k++) {
    const inp = suite.gen(g); const b = typeof inp === 'string' ? enc.encode(inp) : inp; if (b.length > 4096) continue;
    const r = m.bytes(b); (r > 0 || (name === 'json-depth' && r >= 0) ? pos : neg).length < per && (r > 0 || (name === 'json-depth' && r >= 0) ? pos : neg).push([b, r]);
  }
  const cases = [...pos, ...neg]; let agree = 0; const bad = [];
  const queue = [...cases];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let c; (c = queue.pop()); ) {
    const [b, want] = c; const args = ['trace', '--wasm', `wasm/${modName}.wasm`, '--arg', 'i32:4096', '--arg', `i32:${b.length}`, '--max-steps', '1', '--no-memory-events'];
    if (b.length) args.push('--mem-write', `4096:${Buffer.from(b).toString('hex')}`);
    const { stdout } = await run(ZERO, args, { maxBuffer: 1 << 24 }).catch((e) => ({ stdout: e.stdout }));
    const j = JSON.parse(stdout); const got = j.status === 'returned' ? Number(BigInt.asIntN(32, BigInt(j.values[0].hex))) : `status:${j.status}`;
    got === want ? agree++ : bad.push({ hex: Buffer.from(b).toString('hex'), v8: want, zero: got });
  } }));
  report[name] = { cases: cases.length, agree, disagree: bad.length, samples: bad.slice(0, 3) };
  console.log(name, cases.length, 'agree', agree);
}
writeFileSync(new URL('../receipts/zero-interpreter-agreement.json', import.meta.url), JSON.stringify({ zero: '0.13.0', perClass: per, modules: report }, null, 2) + '\n');
