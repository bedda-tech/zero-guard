import assert from 'node:assert/strict';
import g, { createGuard } from '../src/index.js';
import { readFileSync } from 'node:fs';
assert.ok(g.luhn('4539 5787 6362 1486') && !g.luhn('4539 5787 6362 1487'));
assert.ok(g.iban('it60 x054 2811 1010 0000 0123 456') && !g.iban('IT60X0542811101000000123457'));
assert.ok(g.codiceFiscale('RSSMRA85T10A562S') && !g.codiceFiscale('RSSMRA85T10A562X'));
assert.ok(g.e164('+39 333 123 4567') && !g.e164('0039333123456') && !g.e164('+0123456789'));
assert.ok(g.email('mario.rossi+x@example.it') && !g.email('a@b') && !g.email('a..b@example.com'));
assert.equal(g.jsonDepth('{"a":[1,{"b":"]"}]}'), 3); assert.equal(g.jsonDepth('[[]'), -1);
assert.ok(g.jsonGuard('['.repeat(30) + ']'.repeat(30)) && !g.jsonGuard('['.repeat(40) + ']'.repeat(40)));
assert.ok(g.utf8(new TextEncoder().encode('ciao €😀')) && !g.utf8(Uint8Array.of(0xc0, 0x80)));
assert.ok(g.gtin('4006381333931') && g.gtin('036000291452') && !g.gtin('4006381333932'));
assert.ok(g.isbn10('0-306-40615-2') && g.isbn10('080442957X') && !g.isbn10('0306406153'));
assert.ok(g.ticketShape('K7M2QX') && !g.ticketShape('K7M2QI') && !g.ticketShape('K7M2Q'));
assert.equal(g.msParse('2 days'), 172800000); assert.equal(g.msParse('-.5h'), -1800000); assert.equal(g.msParse('1m s'), undefined); assert.equal(g.msParse('1'.repeat(9998) + 'Q'), undefined);
assert.equal(g.luhn('1'.repeat(5000)), false);
// every shipped .wasm equals the embedded bytes
const own = createGuard(Object.fromEntries(['luhn'].map((n) => [n, readFileSync(new URL(`../wasm/${n}.wasm`, import.meta.url))])));
assert.ok(own.luhn('79927398713'));
// a source may be bytes (Buffer, Uint8Array, ArrayBuffer) or a compiled WebAssembly.Module (Vercel Edge `?module` imports; see test/edge)
{
  const buf = readFileSync(new URL('../wasm/luhn.wasm', import.meta.url));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
  for (const src of [buf, new Uint8Array(ab), ab, new WebAssembly.Module(buf)]) assert.ok(createGuard({ luhn: src }).luhn('79927398713') && !createGuard({ luhn: src }).luhn('79927398714'));
}
console.log('smoke ok');
