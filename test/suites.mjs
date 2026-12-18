import { createRequire } from 'node:module';
const require = createRequire((process.env.REFS ?? '/tmp/refs') + '/package.json'); // reference libraries live outside the package (dev-only)
const validator = require('validator');
const ibantools = require('ibantools');
const CFm = require('codice-fiscale-js'); const CF = CFm.CodiceFiscale;
const DIG = '0123456789', UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ALNUM = DIG + UP;
const randStr = (g, alphabet, lenLo, lenHi) => { let o = ''; const n = lenLo + g.int(lenHi - lenLo + 1); for (let i = 0; i < n; i++) o += alphabet[g.int(alphabet.length)]; return o; };
const mutate = (g, s, alphabet) => { if (!s.length) return s; const i = g.int(s.length); switch (g.int(4)) { case 0: return s.slice(0, i) + alphabet[g.int(alphabet.length)] + s.slice(i + 1); case 1: return s.slice(0, i) + s.slice(i + 1); case 2: return s.slice(0, i) + alphabet[g.int(alphabet.length)] + s.slice(i); default: { const j = g.int(s.length); const a = [...s]; [a[i], a[j]] = [a[j], a[i]]; return a.join(''); } } };

// --- Luhn
const luhnMake = (g) => { const body = randStr(g, DIG, 1, 18); for (let c = 0; c < 10; c++) if (validator.isLuhnNumber(body + c) ) return body + c; return body; };
export const suites = {
  luhn: {
    referenceName: 'validator.js isLuhnNumber, plus its own preconditions: only digits, at least 2',
    ref: (s) => /^[0-9]{2,}$/.test(s) && validator.isLuhnNumber(s),
    gen: (g) => { switch (g.int(5)) { case 0: return randStr(g, DIG, 0, 20); case 1: return luhnMake(g); case 2: return mutate(g, luhnMake(g), DIG + 'a -'); case 3: return randStr(g, DIG + ' -aé', 1, 24); default: return mutate(g, randStr(g, DIG, 12, 19), DIG); } },
  },
  iban: {
    referenceName: 'textbook ISO 13616 shape + mod-97 (BigInt); ibantools.isValidIBAN as a one-way check',
    ref: (s) => { if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(s)) return false; const t = s.slice(4) + s.slice(0, 4); let n = ''; for (const c of t) n += c >= 'A' ? c.charCodeAt(0) - 55 : c; return BigInt(n) % 97n === 1n; },
    gen: (g) => { const make = () => { const cc = randStr(g, UP, 2, 2), bban = randStr(g, ALNUM, 11, 30); const rearr = (bban + cc + '00').split('').map((c) => (c >= 'A' ? c.charCodeAt(0) - 55 : c)).join(''); const chk = String(98 - Number(BigInt(rearr) % 97n)).padStart(2, '0'); return cc + chk + bban; }; switch (g.int(5)) { case 0: return randStr(g, ALNUM, 0, 36); case 1: return make(); case 2: return mutate(g, make(), ALNUM + 'a '); case 3: { const [cc, bb] = g.pick([['IT', () => randStr(g, UP, 1, 1) + randStr(g, DIG, 10, 10) + randStr(g, ALNUM, 12, 12)], ['DE', () => randStr(g, DIG, 18, 18)], ['GB', () => randStr(g, UP, 4, 4) + randStr(g, DIG, 14, 14)], ['ES', () => randStr(g, DIG, 20, 20)], ['NL', () => randStr(g, UP, 4, 4) + randStr(g, DIG, 10, 10)]]); const bban = bb(); const rearr = (bban + cc + '00').split('').map((c) => (c >= 'A' ? c.charCodeAt(0) - 55 : c)).join(''); const chk = String(98 - Number(BigInt(rearr) % 97n)).padStart(2, '0'); return g.int(8) === 0 ? mutate(g, cc + chk + bban, ALNUM) : cc + chk + bban; } default: return mutate(g, make(), ALNUM); } },
    hard: (s, _b, got) => ibantools.isValidIBAN(s) && !got,   // ibantools accepts => zero-guard must accept
    after: (s, _b, got, extra) => { if (ibantools.isValidIBAN(s)) extra.ibantools_accepts_and_zero_guard_accepts = (extra.ibantools_accepts_and_zero_guard_accepts ?? 0) + 1; else if (got) extra.zero_guard_accepts_ibantools_rejects_unknown_country_or_bban_structure = (extra.zero_guard_accepts_ibantools_rejects_unknown_country_or_bban_structure ?? 0) + 1; },
  },
  'codice-fiscale': {
    referenceName: 'codice-fiscale-js CodiceFiscale.check',
    ref: (s) => { try { return CF.check(s); } catch { return false; } },
    gen: (g) => { const make = () => { const f = randStr(g, UP, 6, 6) + randStr(g, DIG, 2, 2) + randStr(g, 'ABCDEHLMPRST', 1, 1) + randStr(g, DIG, 2, 2) + randStr(g, UP, 1, 1) + randStr(g, DIG, 3, 3); const omo = 'LMNPQRSTUV'; const a = [...f]; for (const p of [6, 7, 9, 10, 12, 13, 14]) if (g.int(4) === 0) a[p] = omo[Number(a[p])]; const body = a.join(''); return body + CF.getCheckCode(body); }; switch (g.int(5)) { case 0: return randStr(g, ALNUM, 0, 20); case 1: return make(); case 2: return mutate(g, make(), ALNUM); case 3: return randStr(g, UP + DIG, 16, 16); default: return make().replace(/[0-9]/, 'O'); } },
  },
};

// ---- phone, tickets, GTIN, ISBN-10, UTF-8, JSON depth
const TK = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const tkCheck = (s) => { if (!/^[A-HJ-NP-Z2-9]{6}$/.test(s)) return false; const v = [...s].map((c) => TK.indexOf(c)); let sum = 0; for (let i = 0; i < 5; i++) sum += v[i] * (2 * i + 1); return (sum & 31) === v[5]; };
const tkMake = (g) => { const p = randStr(g, TK, 5, 5); const v = [...p].map((c) => TK.indexOf(c)); let sum = 0; for (let i = 0; i < 5; i++) sum += v[i] * (2 * i + 1); return p + TK[sum & 31]; };
const gtinMake = (g, n) => { const b = randStr(g, DIG, n - 1, n - 1); let sum = 0; for (let i = 0; i < n - 1; i++) sum += Number(b[i]) * ((n - i) % 2 === 1 ? 1 : 3); return b + ((10 - (sum % 10)) % 10); };
const isbnMake = (g) => { const b = randStr(g, DIG, 9, 9); let sum = 0; for (let i = 0; i < 9; i++) sum += Number(b[i]) * (10 - i); const c = (11 - (sum % 11)) % 11; return b + (c === 10 ? 'X' : c); };
Object.assign(suites, {
  e164: {
    referenceName: 'regex /^\\+[1-9][0-9]{7,14}$/',
    ref: (s) => /^\+[1-9][0-9]{7,14}$/.test(s),
    gen: (g) => { switch (g.int(4)) { case 0: return '+' + randStr(g, DIG, 6, 16); case 1: return '+' + randStr(g, '123456789', 1, 1) + randStr(g, DIG, 7, 14); case 2: return mutate(g, '+' + randStr(g, '123456789', 1, 1) + randStr(g, DIG, 7, 14), DIG + '+ -()'); default: return randStr(g, DIG + '+ ', 0, 18); } },
  },
  'ticket-shape': { referenceName: 'regex /^[A-HJ-NP-Z2-9]{6}$/', ref: (s) => /^[A-HJ-NP-Z2-9]{6}$/.test(s), module: 'ticket-shape',
    gen: (g) => { switch (g.int(3)) { case 0: return randStr(g, TK, 6, 6); case 1: return mutate(g, randStr(g, TK, 6, 6), ALNUM + 'a-'); default: return randStr(g, ALNUM, 4, 8); } } },
  'ticket-check': { referenceName: 'JS: alphabet lookup + weighted sum 1,3,5,7,9 mod 32', ref: tkCheck,
    gen: (g) => { switch (g.int(4)) { case 0: return tkMake(g); case 1: return mutate(g, tkMake(g), TK + 'IO0'); case 2: return randStr(g, TK, 6, 6); default: return randStr(g, ALNUM, 4, 8); } } },
  gtin: { referenceName: 'validator.js isEAN (8, 13, 14) and isEAN("0" + s) for 12-digit UPC-A',
    ref: (s) => (s.length === 12 ? validator.isEAN('0' + s) : validator.isEAN(s)),
    gen: (g) => { switch (g.int(5)) { case 0: return gtinMake(g, pick8(g)); case 1: return mutate(g, gtinMake(g, pick8(g)), DIG + 'X'); case 2: return randStr(g, DIG, 6, 16); case 3: return gtinMake(g, 13); default: return mutate(g, gtinMake(g, 13), DIG); } } },
  isbn10: { referenceName: 'validator.js isISBN(s, 10), restricted to the 10-character unhyphenated form',
    ref: (s) => /^[0-9]{9}[0-9X]$/.test(s) && validator.isISBN(s, 10),
    gen: (g) => { switch (g.int(4)) { case 0: return isbnMake(g); case 1: return mutate(g, isbnMake(g), DIG + 'X-x'); case 2: return randStr(g, DIG + 'X', 10, 10); default: return randStr(g, DIG + 'X- ', 8, 12); } } },
  utf8: { referenceName: 'TextDecoder("utf-8", { fatal: true })', numeric: false,
    ref: (_s, b) => { try { new TextDecoder('utf-8', { fatal: true }).decode(b); return true; } catch { return false; } },
    gen: (g) => { const n = g.int(12); const out = []; const special = [0xc0, 0xc1, 0xc2, 0xdf, 0xe0, 0xe1, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf3, 0xf4, 0xf5, 0xff, 0x80, 0xbf, 0xa0, 0x9f, 0x90, 0x8f]; for (let i = 0; i < n; i++) { const r = g.int(6); if (r === 0) out.push(g.int(256)); else if (r < 3) out.push(special[g.int(special.length)]); else if (r === 3) out.push(...new TextEncoder().encode(String.fromCodePoint(g.pick([0x41, 0xe9, 0x20ac, 0x1f600, 0x7ff, 0x800, 0xffff, 0x10000, 0x10ffff])))); else out.push(0x80 + g.int(64)); } return Uint8Array.from(out); } },
});
const pick8 = (g) => [8, 12, 13, 14][g.int(4)];
// JSON depth: spec scanner (reference) over arbitrary text, plus true depth of anything JSON.parse accepts
const scan = (s) => { let depth = 0, max = 0, st = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (st === 0) { if (c === '"') st = 1; else if (c === '[' || c === '{') { depth++; if (depth > max) max = depth; } else if (c === ']' || c === '}') { if (depth === 0) return -1; depth--; } } else if (st === 2) st = 1; else if (c === '\\') st = 2; else if (c === '"') st = 0; } return depth || st ? -1 : max; };
const trueDepth = (v) => (v !== null && typeof v === 'object' ? 1 + Math.max(0, ...Object.values(v).map(trueDepth)) : 0);
const randJson = (g, d) => { if (d <= 0 || g.int(3) === 0) return g.pick([1, 'a"]b', null, true, '\\', 'x{', 2.5, '']); if (g.int(2)) return Array.from({ length: g.int(4) }, () => randJson(g, d - 1)); const o = {}; for (let i = g.int(4); i > 0; i--) o[randStr(g, 'ab[{"\\', 1, 3)] = randJson(g, d - 1); return o; };
suites['json-depth'] = { referenceName: 'JS scanner of the same grammar; JSON.parse + true depth on every input JSON.parse accepts', numeric: true,
  ref: (s) => { const r = scan(s); try { const v = JSON.parse(s); if (typeof v === 'object' && v !== null && JSON.stringify(v) === s.replace(/\s+/g, '') && trueDepth(v) !== r) throw new Error('scanner/parse depth mismatch on ' + s); } catch (e) { if (e.message.startsWith('scanner')) throw e; } return r; },
  gen: (g) => { switch (g.int(5)) { case 0: return JSON.stringify(randJson(g, 5)); case 1: return mutate(g, JSON.stringify(randJson(g, 5)), '[]{}"\\ab,:'); case 2: return randStr(g, '[]{}"\\a ', 0, 24); case 3: return '['.repeat(g.int(300)) + ']'.repeat(g.int(300)); default: return JSON.stringify(randJson(g, 7)); } } };

// ---- email shape vs validator.js isEmail (ASCII, no quoted local part, no IP literal, TLD required)
const LOC = "abcxyzABC019!#$%&'*+/=?^_`{|}~-.";
const mkEmail = (g) => { const loc = randStr(g, LOC + 'abcdefg', 1, 20); const labels = Array.from({ length: 1 + g.int(3) }, () => randStr(g, 'abcdefghijklmnopqrstuvwxyz0123456789-', 1, 12)); const tld = randStr(g, 'abcdefghijklmnopqrstuvwxyz', 2, 6); return loc + '@' + [...labels, tld].join('.'); };
suites.email = { referenceName: 'validator.js isEmail({ allow_display_name: false, allow_utf8_local_part: false, require_tld: true, allow_ip_domain: false }) on printable ASCII without quotes',
  ref: (s) => /^[\x21-\x7e]*$/.test(s) && !s.includes('"') && validator.isEmail(s, { allow_utf8_local_part: false, require_tld: true, allow_ip_domain: false }),
  explain: (s, _b, got) => { if (got) return null; const tld = s.slice(s.lastIndexOf('.') + 1).toLowerCase(); return /^xn[a-z0-9-]{2,}$/.test(tld) && !/^[a-z]+$/.test(tld) ? 'punycode TLD (xn--...) accepted by validator.js, not by zero-guard' : null; },
  gen: (g) => { switch (g.int(6)) { case 0: return mkEmail(g); case 1: return mutate(g, mkEmail(g), LOC + '@. \"[]()<>,;:\\'); case 2: return mutate(g, mutate(g, mkEmail(g), LOC + '@.-'), '@.-'); case 3: return randStr(g, 'ab.-@_1', 3, 14); case 4: { const l = mkEmail(g); return 'a'.repeat(60 + g.int(8)) + l.slice(l.indexOf('@')); } default: return randStr(g, LOC + '@.', 0, 30); } } };
