// Exhaustive-ish check of the ticketCheck claim: every single-character substitution of a valid code is rejected.
import { modules } from '../src/embedded.js';
import { load } from '../src/core.js';
const TK = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const m = load(modules['ticket-check']);
let s = 12345; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s; };
let codes = 0, subs = 0, missed = 0;
for (let k = 0; k < 20000; k++) {
  let p = ''; for (let i = 0; i < 5; i++) p += TK[rnd() % 32];
  const v = [...p].map((c) => TK.indexOf(c)); let sum = 0; for (let i = 0; i < 5; i++) sum += v[i] * (2 * i + 1); const code = p + TK[sum & 31];
  if (m.text(code) !== 1) throw new Error('valid code rejected: ' + code);
  codes++;
  for (let i = 0; i < 6; i++) for (const c of TK) { if (c === code[i]) continue; subs++; if (m.text(code.slice(0, i) + c + code.slice(i + 1)) === 1) missed++; }
}
console.log(JSON.stringify({ validCodes: codes, singleCharSubstitutions: subs, accepted: missed }));
