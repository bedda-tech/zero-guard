// zero-guard: input validators whose bytes were written by an agent and verified by zerolang before they run.
// Each validator is one tiny wasm module (335..604 bytes). The wrappers below only normalise the string (plain loops, no regex)
// and hand the bytes to the module. Inputs longer than 4096 bytes are refused: that is the bound the verifier's proof covers.
import { modules as embedded } from './embedded.js';
import { load, MAX_INPUT } from './core.js';

export { MAX_INPUT };

const SPACE = 32, HYPHEN = 45, DOT = 46, LPAREN = 40, RPAREN = 41;

function strip(s, drop) {
  let out = '';
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (!drop.includes(c)) out += s[i]; }
  return out;
}
function upperAscii(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); out += c >= 97 && c <= 122 ? String.fromCharCode(c - 32) : s[i]; }
  return out;
}
// ms@2.1.3's unit constants, built the same way so the products are bit-identical.
const S_ = 1000, M_ = S_ * 60, H_ = M_ * 60, D_ = H_ * 24, W_ = D_ * 7, Y_ = D_ * 365.25;
const MS_UNIT = [0, 1, S_, M_, H_, D_, W_, Y_]; // index = the code the `ms` module returns (1 = ms or no unit)
const tooLong = (s) => typeof s !== 'string' || s.length > MAX_INPUT;

/**
 * Builds the validators from module sources. Pass `WebAssembly.Module` objects (needed on Vercel Edge, where bytes cannot be
 * compiled at run time: `import luhn from '@bedda/zero-guard/wasm/luhn.wasm?module'`) or raw bytes. Defaults to the embedded bytes.
 */
export function createGuard(sources = embedded) {
  const cache = {};
  const run = (name) => (cache[name] ??= load(sources[name]));
  const bool = (name, s) => run(name).text(s) === 1;
  return {
    /** Card / IMEI style Luhn check on digits. Spaces and hyphens are ignored. At least 2 digits. */
    luhn: (s) => !tooLong(s) && bool('luhn', strip(s, [SPACE, HYPHEN])),
    /** IBAN shape (15..34, CC dd then letters/digits) and ISO 7064 mod-97. Spaces ignored, lower case accepted. No per-country length table. */
    iban: (s) => !tooLong(s) && bool('iban', upperAscii(strip(s, [SPACE]))),
    /** Italian codice fiscale: shape, omocodia letters and control character. Lower case accepted. */
    codiceFiscale: (s) => !tooLong(s) && bool('codice-fiscale', upperAscii(s)),
    /** E.164 shape: "+", then 8..15 digits, the first not 0. Spaces, hyphens, dots and brackets are ignored. */
    e164: (s) => !tooLong(s) && bool('e164', strip(s, [SPACE, HYPHEN, DOT, LPAREN, RPAREN])),
    /** ASCII email: local@domain, local 1..64, domain at most 254 with at least two labels. See README for the exact grammar. */
    email: (s) => !tooLong(s) && bool('email', s),
    /** Deepest [] / {} nesting outside strings, -1 if brackets do not balance or a string is left open, -2 if over 4096 bytes. */
    jsonDepth: (s) => (tooLong(s) ? -2 : run('json-depth').text(s)),
    /** true when the text balances and nests no deeper than maxDepth (default 32). Run it before JSON.parse. */
    jsonGuard: (s, maxDepth = 32) => { const d = tooLong(s) ? -2 : run('json-depth').text(s); return d >= 0 && d <= maxDepth; },
    /** Well-formed UTF-8 (no overlongs, surrogates or code points above U+10FFFF). Takes bytes. */
    utf8: (bytes) => bytes.length <= MAX_INPUT && run('utf8').bytes(bytes) === 1,
    /** GTIN-8/12/13/14 (EAN, UPC, ISBN-13) check digit. Digits only. */
    gtin: (s) => !tooLong(s) && bool('gtin', s),
    /** ISBN-10 check digit (9 digits + digit or X). Hyphens and spaces are ignored. */
    isbn10: (s) => !tooLong(s) && bool('isbn10', upperAscii(strip(s, [SPACE, HYPHEN]))),
    /** Short code of the live Crowdia / ROOTS alphabet (6 chars of ABCDEFGHJKLMNPQRSTUVWXYZ23456789). Upper case. */
    ticketShape: (s) => !tooLong(s) && bool('ticket-shape', upperAscii(s)),
    /**
     * Drop-in for the parse path of `ms` (ms('2 days') -> 172800000, undefined when the string is not a duration). Same grammar as ms@2.1.3,
     * including weeks and a leading minus. CVE-2017-20162 was a backtracking regex in ms < 2.0.0; ms 2.0.0 fixed it with a length cap (10000, then 100 in 2.1.x).
     * This one has no regex and no 100-character cap: it is linear and accepts up to 4096 bytes. Strings of 101..4096 characters that ms@2.1.3 refuses
     * by length are parsed here.
     */
    msParse: (v) => {
      const s = String(v);
      if (s.length > MAX_INPUT) return undefined;
      const code = run('ms').text(s);
      if (code < 1) return undefined;
      let e = 0;
      for (; e < s.length; e++) { const c = s.charCodeAt(e); if (!((c >= 48 && c <= 57) || c === 45 || c === 46)) break; }
      return parseFloat(s.slice(0, e)) * MS_UNIT[code];
    },
    /** Short code with a check character (6th char = 1,3,5,7,9 weighted sum of the first five, mod 32). For codes issued with a check digit. */
    ticketCheck: (s) => !tooLong(s) && bool('ticket-check', upperAscii(s)),
  };
}

const guard = createGuard();
export const { luhn, iban, codiceFiscale, e164, email, jsonDepth, jsonGuard, utf8, gtin, isbn10, ticketShape, ticketCheck, msParse } = guard;
export default guard;
