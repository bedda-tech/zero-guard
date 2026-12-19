// Test app for the Vercel Edge runtime: GET /?fn=<validator>&v=<text> -> {"result": ...}. Modules come in through `?module` imports,
// as Vercel's Edge docs require; createGuard receives the objects Edge hands back (they fail `instanceof WebAssembly.Module`).
import { createGuard } from '@bedda/zero-guard';
import luhn from '@bedda/zero-guard/wasm/luhn.wasm?module';
import iban from '@bedda/zero-guard/wasm/iban.wasm?module';
import codiceFiscale from '@bedda/zero-guard/wasm/codice-fiscale.wasm?module';
import e164 from '@bedda/zero-guard/wasm/e164.wasm?module';
import email from '@bedda/zero-guard/wasm/email.wasm?module';
import jsonDepth from '@bedda/zero-guard/wasm/json-depth.wasm?module';
import gtin from '@bedda/zero-guard/wasm/gtin.wasm?module';
import isbn10 from '@bedda/zero-guard/wasm/isbn10.wasm?module';
import ticketShape from '@bedda/zero-guard/wasm/ticket-shape.wasm?module';

export const config = { runtime: 'edge' };

const guard = createGuard({ luhn, iban, 'codice-fiscale': codiceFiscale, e164, email, 'json-depth': jsonDepth, gtin, isbn10, 'ticket-shape': ticketShape });

export default function middleware(request) {
  const url = new URL(request.url);
  const fn = url.searchParams.get('fn'), v = url.searchParams.get('v') ?? '';
  if (!fn) return Response.json({ runtime: typeof EdgeRuntime === 'string' ? EdgeRuntime : 'unknown', moduleIsInstanceOfWebAssemblyModule: luhn instanceof WebAssembly.Module });
  if (typeof guard[fn] !== 'function') return Response.json({ error: 'unknown fn' }, { status: 400 });
  try { return Response.json({ result: guard[fn](v) }); } catch (e) { return Response.json({ error: String(e?.message ?? e) }, { status: 500 }); }
}
