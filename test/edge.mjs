// Runs the wrapper on the REAL Vercel Edge runtime: asks a deployed test app (test/edge/) every case and compares with the Node answer.
// Usage: node test/edge.mjs <https://deployment-url> [out.json]      Deploy with scripts/edge-test.sh.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import g from '../src/index.js';

const base = process.argv[2]?.replace(/\/$/, '');
if (!base) { console.error('usage: node test/edge.mjs <url> [out.json]'); process.exit(2); }
const cases = [
  ['luhn', '4539 5787 6362 1486'], ['luhn', '4539 5787 6362 1487'], ['iban', 'it60 x054 2811 1010 0000 0123 456'], ['iban', 'IT60X0542811101000000123457'],
  ['codiceFiscale', 'RSSMRA85T10A562S'], ['codiceFiscale', 'RSSMRA85T10A562X'], ['e164', '+39 333 123 4567'], ['e164', '0039333123456'],
  ['email', 'mario.rossi+x@example.it'], ['email', 'a..b@example.com'], ['jsonDepth', '{"a":[1,{"b":"]"}]}'], ['jsonDepth', '[[]'],
  ['gtin', '4006381333931'], ['gtin', '4006381333932'], ['isbn10', '0-306-40615-2'], ['ticketShape', 'ABC234'], ['ticketShape', 'ABC0O1'],
  ['luhn', '1'.repeat(5000)], ['email', 'a'.repeat(300) + '@example.com'],
];
const info = await (await fetch(base + '/')).json();
const rows = [];
for (const [fn, v] of cases) {
  const r = await fetch(`${base}/?fn=${fn}&v=${encodeURIComponent(v)}`);
  const body = await r.json();
  const want = g[fn](v);
  rows.push({ fn, input: v.length > 40 ? `${v.slice(0, 12)}…(${v.length} chars)` : v, edge: body.result ?? body.error, node: want, ok: r.status === 200 && body.result === want });
}
const bad = rows.filter((r) => !r.ok);
const report = { runtime: info.runtime, moduleIsInstanceOfWebAssemblyModule: info.moduleIsInstanceOfWebAssemblyModule, cases: rows.length, mismatches: bad.length, rows };
if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(report, null, 2) + '\n');
console.log(`edge runtime "${info.runtime}": ${rows.length - bad.length}/${rows.length} cases match Node; ?module object instanceof WebAssembly.Module = ${info.moduleIsInstanceOfWebAssemblyModule}`);
assert.equal(bad.length, 0, 'mismatches: ' + JSON.stringify(bad));
