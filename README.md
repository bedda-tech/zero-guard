# zero-guard

**Try to hang it, live in your browser: https://zero-guard-beddatech.vercel.app**

**Input validators that cannot hang your server.** Each one is a 335–604 byte WebAssembly module whose function bytes were
written by an agent and checked by [zerolang](https://github.com/vercel-labs/zerolang)'s verifier before they run.

> **The guarantee, in one sentence:** for any input of up to 4096 bytes, each validator is proven (by `zero verify-wasm-leaf`,
> zerolang v0.13.0) to finish in a bounded number of steps and to read only inside its input and its own lookup table.

```js
import { iban, codiceFiscale, email, jsonGuard } from '@bedda/zero-guard';

iban('IT60 X054 2811 1010 0000 0123 456');   // true
codiceFiscale('RSSMRA85T10A562S');           // true
email('mario.rossi+roots@example.it');       // true
jsonGuard(body, 32);                          // false if brackets are unbalanced or nest deeper than 32 (run before JSON.parse)
```

Works in Node 22+, browsers, Vercel Functions and Vercel Edge (see below). No dependencies. `npm i @bedda/zero-guard`.

## Why

Regex validators with nested quantifiers are a recurring CVE class: one crafted string freezes the process. The regex below is the
"evil email regex" from OWASP's ReDoS page. Measured on this repo (`npm run redos`, Node 25, GB10 aarch64, [receipts/redos.json](receipts/redos.json)):

| attack string | regex | zero-guard `email()` |
|---|---|---|
| 21 chars | 2 ms | 1.4 µs |
| 25 chars | 35 ms | 0.4 µs |
| 29 chars | 572 ms | 0.6 µs |
| 31 chars | 2,249 ms | 0.7 µs |
| **4096 bytes** | **did not finish; killed after 10 s** | **4.5 µs** |

Every two extra characters cost the regex about 4×. The validator's cost does not depend on the content, only on the length, and
the length is capped at 4096.

## What is in it

| Function | Accepts | Module | Authored body | Compared against, on 1,000,000 fuzzed inputs each |
|---|---|---|---|---|
| `luhn(s)` | ≥2 digits with a valid Luhn sum (spaces and hyphens ignored) | 335 B | 101 B | validator.js `isLuhnNumber`: 0 disagreements |
| `iban(s)` | 15–34 chars, `CC dd`, letters/digits, ISO 7064 mod-97 = 1 (spaces ignored, lower case accepted) | 335 B | 169 B | textbook BigInt mod-97: 0 disagreements; ibantools `isValidIBAN`: every IBAN it accepts is accepted here (140,878 shared accepts, 0 misses) |
| `codiceFiscale(s)` | 16 chars, omocodia letters, month letter, control character | 373 B | 210 B | codice-fiscale-js `check`: 0 disagreements |
| `e164(s)` | `+` and 8–15 digits, first not 0 (spaces, hyphens, dots, brackets ignored) | 335 B | 103 B | regex `^\+[1-9][0-9]{7,14}$`: 0 disagreements |
| `email(s)` | ASCII `local@domain`, see grammar below | 604 B | 251 B | validator.js `isEmail`: 0 disagreements; 8 explained differences (`xn--` TLDs) |
| `jsonDepth(s)` / `jsonGuard(s, max)` | nesting depth of `[]{}` outside strings, `-1` if unbalanced | 335 B | 170 B | a JS scanner of the same grammar: 0; `JSON.parse` true depth on everything it accepts |
| `utf8(bytes)` | well-formed UTF-8 (no overlongs, surrogates, > U+10FFFF) | 335 B | 228 B | `TextDecoder({fatal:true})`: 0 disagreements |
| `gtin(s)` | GTIN-8/12/13/14 check digit (EAN, UPC, ISBN-13) | 335 B | 107 B | validator.js `isEAN`: 0 disagreements |
| `isbn10(s)` | 9 digits + digit or `X`, mod 11 | 335 B | 103 B | validator.js `isISBN(s, 10)`: 0 disagreements |
| `ticketShape(s)` | 6 chars of `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (every live Crowdia/ROOTS short code) | 335 B | 104 B | regex `^[A-HJ-NP-Z2-9]{6}$`: 0 disagreements |
| `ticketCheck(s)` | same, plus a check character: `v6 = (1·v1+3·v2+5·v3+7·v4+9·v5) mod 32` | 335 B | 166 B | a JS implementation: 0 disagreements |
| `msParse(s)` | drop-in for the parse path of `ms`: `"2 days"` → `172800000`, `undefined` if not a duration; grammar of ms@2.1.3 (weeks, leading minus), up to 4096 chars | 2,584 B (79 B of code + a 2,236 B table) | 79 B | real ms@2.1.3 on every input of ≤100 chars, and its regex with the cap lifted on all: 1,333,753 inputs (1,000,000 random + 333,753 exhaustive), 0 disagreements |

All twelve modules together are 6,576 bytes. Totals, hashes and verifier verdicts: [receipts/MANIFEST.json](receipts/MANIFEST.json).
A separate run feeds 1,320 sampled inputs (accepted and rejected) through `zero`'s own interpreter instead of V8: 1,320 identical results
([receipts/zero-interpreter-agreement.json](receipts/zero-interpreter-agreement.json)).

**`email` grammar.** Local part 1–64 of `A-Za-z0-9` and ``!#$%&'*+/=?^_`{|}~-`` plus `.` (not first, not last, never doubled); domain at most
254 bytes, at least two dot-separated labels of 1–63 `A-Za-z0-9-` not starting or ending with `-`, last label letters only and ≥2 long.
No quoted local parts, no IP literals, no non-ASCII (convert IDNs to punycode first; punycode `xn--` TLDs are the one place it is stricter than validator.js).

**`iban` does not apply the per-country length and BBAN tables.** It checks shape and checksum. Use ibantools when you must reject
`XX` countries or a wrong length for a real one; zero-guard accepted 246,964 fuzzed strings that ibantools refused for exactly those reasons.

**Ticket codes.** The short codes issued today (6 characters, 32-character alphabet) carry no check character, so `ticketShape` is the check that fits
them: it rejects a mistyped or foreign code offline, before any network call. `ticketCheck` is for codes issued *with* a check character; the odd weights are
coprime to 32, so any single wrong character is caught. Issuing such codes means changing the code generator.

## CVE-2017-20162, proven out

`ms` (Vercel's own package, about 837 million npm downloads in the week before 19 Dec 2026) had a regex in `parse()` that backtracks:
[CVE-2017-20162](https://nvd.nist.gov/vuln/detail/CVE-2017-20162) / [GHSA-w9mr-4mfr-499f](https://github.com/advisories/GHSA-w9mr-4mfr-499f), "Inefficient Regular Expression Complexity", CVSS 5.3, affects `ms < 2.0.0`.
**Upstream is already patched**: `ms` 2.0.0 (vercel/ms PR 89) caps the input at 100 characters, and the current 2.1.3 keeps that cap. This section does not claim anyone is still exposed through current `ms`.
It is a test of the method on a real bug: can the verified-wasm approach take the same grammar and make the slowness impossible instead of capped?

`msParse(s)` is that function. The grammar is ms@2.1.3's, as a byte-at-a-time state machine: one loop, one table lookup per byte, no backtracking by construction, and
`zero verify-wasm-leaf` proves the loop is bounded (≤4096 iterations) and every read is in bounds ([receipts/ms.verify.json](receipts/ms.verify.json)).
`npm run bench:cve` runs the CVE's own exploit shape (`"1"` repeated, then `Q`, from the fix PR) on the last vulnerable release, ms@1.0.0, on the fixed releases, and on `msParse`
([receipts/cve-2017-20162.json](receipts/cve-2017-20162.json), Node 25, GB10 aarch64, median of 5 rounds):

| exploit string | ms@1.0.0 (vulnerable) | ms@2.1.3 (patched) | `msParse` |
|---|---|---|---|
| 1,000 chars | 3.65 ms | 0.008 µs (refused: over 100) | 3.4 µs (a full parse, answer `undefined`) |
| 2,000 chars | 14.8 ms | 0.008 µs (refused) | 6.0 µs |
| 3,000 chars | 33.2 ms | 0.008 µs (refused) | 9.5 µs |
| **4,096 chars** | **61.8 ms** | 0.008 µs (refused) | **12.2 µs** |
| 9,999 chars (the PR's own string) | 375.5 ms in one call | 0.007 µs (refused) | 0.018 µs (refused: over 4096) |

What this shows and what it does not:

- The vulnerable regex is quadratic, not exponential: 62 ms at 4,096 characters, 0.3 s at 10,000. A denial-of-service that costs the attacker one request per few hundred milliseconds of your CPU, not a hang. CVSS 5.3 is about right.
- **The patched upstream is faster than `msParse` on these strings**, because it refuses them at 100 characters without reading them. `msParse` reads all of a 4,096-character string, in linear time (about 3 ns per byte, growing in a straight line from 1,000 to 4,096 chars), and refuses beyond 4,096, the bound the proof covers. The difference is that the time is a proof, not a cap you have to pick: you can raise the length limit without reopening the bug.
- One intentional difference to ms@2.1.3: strings of 101 to 4,096 characters. ms@2.1.3 returns `undefined` for them by its length cap; `msParse` parses them. The differential test counts those (533 of the 1,001 long inputs it generated) and checks each against ms's own regex with the cap lifted. No other difference was found on 1,333,753 inputs ([receipts/diff-ms.json](receipts/diff-ms.json); `node test/diff-ms.mjs`, needs `ms@2.1.3` in `$REFS`). The grammar includes the traps of a case-insensitive JS regex: `ſ` (long s), `ı` and the Kelvin sign are in the noise alphabet and are rejected by both.
- Only `parse()` is replaced. `ms(number)` formatting is untouched and still yours to use from `ms`.
- **How it was made, honestly:** the 79 bytes of code are typed by hand like the other modules ([hex/ms.body.hex](hex/ms.body.hex)). The 2,236-byte data segment (transition table, byte classes, accepting states) is generated from the unit list by [scripts/gen-ms-dfa.mjs](scripts/gen-ms-dfa.mjs), which is a script and so breaks zerolang's "no generator between the author and the bytes" for that table. The differential test, which compares every table row against the real regex, is what covers it, not the verifier. The verifier covers the loop and the memory accesses.

## Speed (honest)

Calls per second including the wrapper (string → UTF-8 → memory → call), median of 5 runs, [receipts/speed.json](receipts/speed.json):

| | zero-guard | reference |
|---|---|---|
| `luhn` | 1.24 M/s | validator.js 11.3 M/s |
| `iban` | 1.00 M/s | ibantools 0.97 M/s |
| `codiceFiscale` | 1.35 M/s | codice-fiscale-js 5.9 M/s |
| `email` | 1.53 M/s | validator.js 0.94 M/s |
| `gtin` | 1.38 M/s | validator.js 8.3 M/s |
| `utf8`, 536 bytes | 2.34 M/s | `TextDecoder` fatal 1.62 M/s |

On short, well-formed input V8's own code is often faster. The reason to use this is the worst case: a 4096-byte input that makes every loop run to the end costs
4–40 µs (`luhn` 39 µs including JS normalisation, `utf8` 4.3 µs, `jsonDepth` 6–7 µs).

## What the proof says, and what it does not

- **Proven by the verifier** (`receipts/*.verify.json`, code `verified`): only allowed instructions (no calls, no memory writes, no imports), every loop has one
  counter that moves in constant steps and is compared with `len` or a constant, and every load is inside `[ptr, ptr+len)` or inside the module's own 1-page memory, for `len ≤ 4096`.
  It fails closed: [receipts/negative](receipts/negative) holds a loop with no bound, a read with no length check, and a loop that never compares with `len`, each refused.
- **Not proven: that the answer is right.** That is what the differential tests are for. 11 modules × 1,000,000 inputs, deterministic seed, mixing random strings, valid-by-construction
  values, and single-character mutations of valid values. A million fuzzed inputs is evidence, not a proof of equivalence.
- **Not covered:** the JS wrapper (normalisation is plain loops, no regex), `TextEncoder`, and the engine that runs the wasm.
- **Inputs over 4096 bytes are refused** (`false`, or `-2` from `jsonDepth`): the proof is for that bound. For `jsonGuard` that means large bodies need a size limit upstream.
- The `JSON` guard counts depth and balance. It does not match `[` with `}` and does not parse; it exists to stop depth bombs before `JSON.parse`.

## How it was made

zerolang's rule: no compiler, assembler or generator sits between the author and the bytes. Every module's function body is hex written out in
[`hex/*.body.hex`](hex) with a comment per line. `scripts/pack.sh` concatenates the container header (the unchanged `wasm32-core` template from zerolang v0.13.0), the body and the slot's closing byte,
and runs `zero pack`, `zero validate-wasm --require-padded` and `zero verify-wasm-leaf`; `scripts/embed.mjs` base64-copies the resulting `.wasm` files into `src/embedded.js` so the package works without file access.

Reproduce (needs `zero` 0.13.0: release asset `zero-linux-arm64` or your platform's, checked against `CHECKSUMS.txt`):

```sh
npm test                 # smoke tests
npm run verify           # re-pack and re-verify every module with zero (rewrites receipts/*.verify.json)
npm run diff             # 11 x 1,000,000 differential inputs (needs validator, ibantools, codice-fiscale-js; REFS=/dir)
npm run agree            # sampled inputs through zero's interpreter vs V8
npm run redos            # the table above
npm run bench:cve        # CVE-2017-20162 table (needs ms@1.0.0, 2.0.0, 2.1.3 as npm aliases ms100, ms200, ms in $REFS)
node test/diff-ms.mjs    # msParse vs ms@2.1.3, 1.33M inputs
```

Vercel Edge cannot compile wasm from bytes at run time. Import the module files instead and pass them in (the import form follows Vercel's Edge docs). This is tested on the real Edge runtime: `scripts/edge-test.sh` deploys [`test/edge/`](test/edge) and `test/edge.mjs` asks it 19 cases; all 19 match Node ([`receipts/edge-runtime.json`](receipts/edge-runtime.json)). A plain-project `middleware.js` runs on the Node runtime unless it exports `config = { runtime: 'edge' }`:

```js
import luhnWasm from '@bedda/zero-guard/wasm/luhn.wasm?module';
import { createGuard } from '@bedda/zero-guard';
const guard = createGuard({ luhn: luhnWasm });   // pass only the modules you use
```

## Status

0.2.0 adds `msParse` (CVE-2017-20162 section above) and includes 0.1.2's Edge fix. 0.1.2 was never published; the published 0.1.1 still has the Edge bug described next. 0.1.0 was published 18 Dec 2026, 0.1.1 fixed an import comment. **0.1.2 fixes `createGuard` on Vercel Edge:** the object a `?module` import returns on Edge fails `instanceof WebAssembly.Module`, so 0.1.1 tried to compile it as bytes and threw `Argument 0 must be a buffer source` ([`receipts/edge-runtime-before-fix.json`](receipts/edge-runtime-before-fix.json): 18 of 19 cases failed that way; the 19th is an over-length input rejected before any wasm runs). `load()` now decides by the bytes. On npm as `@bedda/zero-guard`. License: Apache-2.0 (see [NOTICE](NOTICE)).
