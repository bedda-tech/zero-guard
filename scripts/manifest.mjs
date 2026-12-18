// Writes receipts/MANIFEST.json: hashes, sizes, verifier verdicts and differential-test totals for every module.
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const R = (p) => new URL(`../${p}`, import.meta.url);
const names = readdirSync(R('wasm')).filter((f) => f.endsWith('.wasm')).map((f) => f.slice(0, -5)).sort();
const rows = names.map((n) => {
  const bytes = readFileSync(R(`wasm/${n}.wasm`)); const v = JSON.parse(readFileSync(R(`receipts/${n}.verify.json`), 'utf8')); const val = JSON.parse(readFileSync(R(`receipts/${n}.validate.json`), 'utf8'));
  const d = existsSync(R(`receipts/diff-${n}.json`)) ? JSON.parse(readFileSync(R(`receipts/diff-${n}.json`), 'utf8')) : null;
  const body = readFileSync(R(`hex/${n}.body.hex`), 'utf8').split('\n').map((l) => l.replace(/;.*/, '').trim()).join(' ').split(/\s+/).filter(Boolean).length;
  return { module: n, wasmBytes: bytes.length, authoredBodyBytes: body, sha256: createHash('sha256').update(bytes).digest('hex'), verify: v.code, validate: val.code, loops: v.facts?.loops, boundedLoops: v.facts?.boundedLoops, memoryOps: v.facts?.memoryOps, writesMemory: v.facts?.writesMemory, calls: v.facts?.calls,
    fuzzedInputs: d?.inputs ?? null, disagreements: d?.disagreements ?? null, explainedDifferences: d?.explainedDifferences ?? null, reference: d?.reference ?? null };
});
writeFileSync(R('receipts/MANIFEST.json'), JSON.stringify({ zero: '0.13.0', target: 'wasm32-core', profile: 'zerolang-wasm32-leaf-v1', totalWasmBytes: rows.reduce((a, r) => a + r.wasmBytes, 0), modules: rows }, null, 2) + '\n');
console.table(rows.map(({ module, wasmBytes, authoredBodyBytes, verify, fuzzedInputs, disagreements }) => ({ module, wasmBytes, authoredBodyBytes, verify, fuzzedInputs, disagreements })));
