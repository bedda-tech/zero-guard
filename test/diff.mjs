// Differential test: zero-guard wasm module vs a JS reference on N fuzzed inputs. Usage: node test/diff.mjs <name> [N] [seed]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { modules } from '../src/embedded.js';
import { load } from '../src/core.js';
import { suites } from './suites.mjs';

const [name, nArg, seedArg] = process.argv.slice(2);
const N = Number(nArg ?? 1000000);
let s = (Number(seedArg ?? 1) >>> 0) || 1;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const int = (n) => Math.floor(rnd() * n);
const pick = (a) => a[int(a.length)];
const suite = suites[name];
if (!suite) throw new Error('unknown suite ' + name);
const mod = load(modules[suite.module ?? name]);
const enc = new TextEncoder();
let disagreements = 0, accepted = 0, rejected = 0, extra = {};
const samples = [];
const t0 = process.hrtime.bigint();
for (let k = 0; k < N; k++) {
  const input = suite.gen({ rnd, int, pick, k });          // a string, or a Uint8Array for byte-level suites
  const bytes = typeof input === 'string' ? enc.encode(input) : input;
  if (bytes.length > 4096) continue;
  const got = mod.bytes(bytes);
  const want = suite.ref(input, bytes);
  const numeric = typeof want === 'number' && suite.numeric === true;
  const gotB = numeric ? got : got === 1, wantB = numeric ? want : want === true || want === 1;
  (numeric ? got >= 0 : gotB) ? accepted++ : rejected++;
  if (gotB !== wantB) {
    const why = suite.explain?.(input, bytes, gotB) ?? null;
    if (why) { extra[why] = (extra[why] ?? 0) + 1; continue; }
    disagreements++;
    if (samples.length < 10) samples.push({ input: typeof input === 'string' ? input : Buffer.from(input).toString('hex'), got: gotB, want: wantB });
  }
  if (suite.hard?.(input, bytes, gotB)) { disagreements++; if (samples.length < 10) samples.push({ input: String(input), got: gotB, want: 'reference library accepts' }); }
  suite.after?.(input, bytes, gotB, extra);
}
const ms = Number(process.hrtime.bigint() - t0) / 1e6;
const result = { name, inputs: N, seed: Number(seedArg ?? 1), accepted, rejected, disagreements, explainedDifferences: extra, samples, reference: suite.referenceName, seconds: +(ms / 1000).toFixed(1) };
console.log(JSON.stringify(result));
writeFileSync(new URL(`../receipts/diff-${name}.json`, import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.exit(disagreements ? 1 : 0);
