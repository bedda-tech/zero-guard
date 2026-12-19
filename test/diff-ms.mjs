// Differential test for msParse (the `ms` module) against the real ms@2.1.3 from npm and against a copy of its parse() with the 100-character cap lifted.
// Usage: node test/diff-ms.mjs [N] [seed]   (references: ms@2.1.3 in $REFS/node_modules, default /tmp/refs)
// Rules: for every input of 100 characters or fewer, msParse must equal ms@2.1.3 exactly (Object.is). For longer inputs (101..4096) ms@2.1.3 refuses by length;
// there msParse must equal the uncapped copy of the same regex. Those are the only explained differences: "upstream_length_cap".
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { msParse } from '../src/index.js';
const require = createRequire((process.env.REFS ?? '/tmp/refs') + '/package.json');
const ms = require('ms');
const N = Number(process.argv[2] ?? 1000000);
let seed = (Number(process.argv[3] ?? 1) >>> 0) || 1;
const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed >>>= 0; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
const int = (n) => Math.floor(rnd() * n), pick = (a) => a[int(a.length)];

// ms@2.1.3 parse(), verbatim except the length cap (4096 instead of 100)
const sec = 1000, min = sec * 60, hour = min * 60, day = hour * 24, week = day * 7, year = day * 365.25;
function uncapped(str) {
  if (str.length > 4096) return;
  const match = /^(-?(?:\d+)?\.?\d+) *(milliseconds?|msecs?|ms|seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w|years?|yrs?|y)?$/i.exec(str);
  if (!match) return;
  const n = parseFloat(match[1]); const type = (match[2] || 'ms').toLowerCase();
  switch (type) {
    case 'years': case 'year': case 'yrs': case 'yr': case 'y': return n * year;
    case 'weeks': case 'week': case 'w': return n * week;
    case 'days': case 'day': case 'd': return n * day;
    case 'hours': case 'hour': case 'hrs': case 'hr': case 'h': return n * hour;
    case 'minutes': case 'minute': case 'mins': case 'min': case 'm': return n * min;
    case 'seconds': case 'second': case 'secs': case 'sec': case 's': return n * sec;
    case 'milliseconds': case 'millisecond': case 'msecs': case 'msec': case 'ms': return n;
    default: return undefined;
  }
}
const upstream = (s) => { if (s.length === 0) return undefined; return ms(s); }; // ms('') throws; as a parse result that is "not a duration"

const WORDS = ['milliseconds', 'millisecond', 'msecs', 'msec', 'ms', 'seconds', 'second', 'secs', 'sec', 's', 'minutes', 'minute', 'mins', 'min', 'm', 'hours', 'hour', 'hrs', 'hr', 'h', 'days', 'day', 'd', 'weeks', 'week', 'w', 'years', 'year', 'yrs', 'yr', 'y'];
const caseify = (w) => [...w].map((c) => (rnd() < 0.3 ? c.toUpperCase() : c)).join('');
const digits = (n) => { let o = ''; for (let i = 0; i < n; i++) o += int(10); return o; };
const valid = () => (rnd() < 0.2 ? '-' : '') + (rnd() < 0.8 ? digits(int(7)) : '') + (rnd() < 0.4 ? '.' : '') + digits(rnd() < 0.9 ? 1 + int(5) : 0) + ' '.repeat(rnd() < 0.5 ? 0 : 1 + int(3)) + (rnd() < 0.85 ? caseify(pick(WORDS)) : '');
const NOISE = '0123456789-. aAmMsShHdDwWyYeEcCnNoOiItTuUrRlLkK\t\n+,_x€ſıK\u0000';
const mutate = (s) => { if (!s.length) return s; const i = int(s.length); switch (int(4)) { case 0: return s.slice(0, i) + pick([...NOISE]) + s.slice(i + 1); case 1: return s.slice(0, i) + s.slice(i + 1); case 2: return s.slice(0, i) + pick([...NOISE]) + s.slice(i); default: { const j = int(s.length); const a = [...s]; [a[i], a[j]] = [a[j], a[i]]; return a.join(''); } } };
const fromAlphabet = (a, lo, hi) => { let o = ''; const n = lo + int(hi - lo + 1); for (let i = 0; i < n; i++) o += a[int(a.length)]; return o; };
const long = () => { const n = 90 + int(4000); const body = '1'.repeat(n); switch (int(4)) { case 0: return body + 'Q'; case 1: return body + '!'; case 2: return body + ' ' + pick(WORDS); default: return body.slice(0, n - 5) + '.' + digits(3) + pick(WORDS); } };
const gen = (k) => { if (k % 997 === 0) return long(); switch (int(5)) { case 0: return valid(); case 1: return mutate(valid()); case 2: return mutate(mutate(valid())); case 3: return fromAlphabet([...NOISE], 0, 12); default: return fromAlphabet([...'0123456789-. msdhwyeco'], 1, 9); } };

let inputs = 0, accepted = 0, rejected = 0, disagreements = 0, capDifferences = 0, longChecked = 0;
const samples = [];
const check = (s) => {
  inputs++;
  const got = msParse(s);
  got === undefined ? rejected++ : accepted++;
  const want = s.length > 4096 ? undefined : uncapped(s);
  let bad = !Object.is(got, want);                       // always: the uncapped regex is the full reference
  if (s.length <= 100) bad = bad || !Object.is(got, upstream(s));   // and the real ms@2.1.3 itself, exactly
  else { longChecked++; if (Object.is(upstream(s), undefined) && got !== undefined) capDifferences++; }
  if (bad) { disagreements++; if (samples.length < 10) samples.push({ input: s.slice(0, 80), len: s.length, got, want, upstream: upstream(s) }); }
};
const t0 = process.hrtime.bigint();
for (let k = 0; k < N; k++) check(gen(k));
// exhaustive: every string up to 6 characters over 8 symbols, and every unit word in every case with every sign/number shape
const SYM = ['1', '.', '-', ' ', 'm', 's', 'd', 'Y'];
let exhaustive = 0;
const rec = (prefix, depth) => { check(prefix); exhaustive++; if (depth === 0) return; for (const c of SYM) rec(prefix + c, depth - 1); };
rec('', 6);
for (const w of WORDS) { const caseCount = 1 << Math.min(w.length, 12); for (let m = 0; m < caseCount; m++) { const wc = [...w].map((c, i) => ((m >> i) & 1 ? c.toUpperCase() : c)).join(''); for (const pre of ['1', '-1.5 ', '.5', '10   ', '-.25']) { check(pre + wc); exhaustive++; } } }
const seconds = Number(process.hrtime.bigint() - t0) / 1e9;
const result = { name: 'ms', inputs, randomInputs: N, exhaustiveInputs: exhaustive, seed: Number(process.argv[3] ?? 1), accepted, rejected, disagreements, inputsOver100Chars: longChecked,
  explainedDifferences: { upstream_length_cap: capDifferences }, samples, reference: 'ms@2.1.3 (npm) for inputs of 100 chars or fewer; its parse() regex with the cap lifted to 4096 for every input', seconds: +seconds.toFixed(1) };
console.log(JSON.stringify(result));
writeFileSync(new URL('../receipts/diff-ms.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.exit(disagreements ? 1 : 0);
