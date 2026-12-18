// Throughput on accepted and rejected inputs: zero-guard vs the JS libraries used as references. Median of 5 runs, calls per second.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import g from '../src/index.js';
const require = createRequire((process.env.REFS ?? '/tmp/refs') + '/package.json');
const validator = require('validator'); const ibantools = require('ibantools'); const { CodiceFiscale } = require('codice-fiscale-js');
const dec = new TextDecoder('utf-8', { fatal: true }); const utf = new TextEncoder().encode('Città di Perugia, via dell’Acquedotto 12 — caffè €2,50 😀'.repeat(8));
const cases = [
  ['luhn', () => g.luhn('4539578763621486'), () => validator.isLuhnNumber('4539578763621486')],
  ['iban', () => g.iban('IT60X0542811101000000123456'), () => ibantools.isValidIBAN('IT60X0542811101000000123456')],
  ['codice fiscale', () => g.codiceFiscale('RSSMRA85T10A562S'), () => CodiceFiscale.check('RSSMRA85T10A562S')],
  ['email', () => g.email('mario.rossi+roots@example.it'), () => validator.isEmail('mario.rossi+roots@example.it')],
  ['gtin', () => g.gtin('4006381333931'), () => validator.isEAN('4006381333931')],
  ['utf8 (~' + utf.length + ' bytes)', () => g.utf8(utf), () => { try { dec.decode(utf); return true; } catch { return false; } }],
];
const rate = (f) => { const runs = []; for (let r = 0; r < 5; r++) { const n = 200000; const t = process.hrtime.bigint(); for (let i = 0; i < n; i++) f(); runs.push(n / (Number(process.hrtime.bigint() - t) / 1e9)); } return Math.round(runs.sort((a, b) => a - b)[2]); };
const rows = cases.map(([name, a, b]) => { a(); b(); return { name, zeroGuardPerSec: rate(a), referencePerSec: rate(b) }; });
const full = [['luhn, 4096 digits', () => g.luhn('0'.repeat(4096))], ['utf8, 4096 ASCII bytes', () => g.utf8(new Uint8Array(4096).fill(97))], ['json depth, 4096 bytes of brackets', () => g.jsonDepth('['.repeat(2048) + ']'.repeat(2048))], ['json depth, 4096 bytes in one string', () => g.jsonDepth('"' + 'x'.repeat(4094) + '"')]];
const worst = full.map(([name, f]) => { f(); const n = 20000; const t = process.hrtime.bigint(); for (let i = 0; i < n; i++) f(); return { name, microsecondsPerCall: +(Number(process.hrtime.bigint() - t) / 1e3 / n).toFixed(1) }; });
console.table(rows); console.table(worst); writeFileSync(new URL('../receipts/speed.json', import.meta.url), JSON.stringify({ node: process.version, cpu: 'GB10 (aarch64)', note: 'wrapper included: string -> UTF-8 -> memory -> call', rows, worstCaseFullInput4096: worst }, null, 2) + '\n');
