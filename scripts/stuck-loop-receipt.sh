#!/usr/bin/env bash
# Validate-vs-verify receipt: the Luhn leaf with ONE byte changed (i = i + 1 -> i = i + 0, hex/luhn.hex line 27).
# V8 accepts it, it hangs on a valid card number, zero verify-wasm-leaf rejects it, zero-equiv finds the hang and the loop.
# Needs zero (ZERO=...) and, for the last step, a checkout of zero-equiv (ZERO_EQUIV=...; its luhn reference needs no packages).
set -euo pipefail
cd "$(dirname "$0")/.."
ZERO="${ZERO:-$HOME/zero-cli/zero}"; ZE="${ZERO_EQUIV:-$HOME/oliver/projects/bedda-labs/zero-equiv}"
F=fixtures/stuck-loop/luhn-stuck
mkdir -p fixtures/stuck-loop
# only the byte changes; the author's comment still says "i = i + 1", as it would after a real typo
sed 's|^20 02 41 01 6a 22 02 20 01 49 0d 00 |20 02 41 00 6a 22 02 20 01 49 0d 00 |' hex/luhn.hex > $F.hex
[ "$(diff hex/luhn.hex $F.hex | grep -c '^>')" = 1 ] || { echo "expected exactly one changed line"; exit 1; }
"$ZERO" pack --file $F.hex --out $F.wasm > /tmp/stuck-pack.json
"$ZERO" verify-wasm-leaf --wasm $F.wasm --target wasm32-core > /tmp/stuck-verify.json || true
node scripts/stuck-run.mjs wasm/luhn.wasm 4111111111111111 2000 > /tmp/stuck-good.json
node scripts/stuck-run.mjs $F.wasm 4111111111111111 2000 > /tmp/stuck-bad.json
(cd /tmp && node "$ZE/bin/zero-equiv.mjs" --ref "$ZE/examples/zero-guard/luhn.ref.mjs" --wasm "$OLDPWD/$F.wasm" --source "$OLDPWD/$F.hex" --zero "$ZERO" --timeout-ms 2000 --json > /tmp/stuck-equiv.json) || true
node -e '
const fs=require("fs"),j=(f)=>JSON.parse(fs.readFileSync(f,"utf8")),F="'$F'",H=process.env.HOME;
const v=j("/tmp/stuck-verify.json"),e=j("/tmp/stuck-equiv.json"),bytes=fs.readFileSync(F+".wasm"),f=e.findings[0],end=f.location.end;
const out={
  what:"zero-guard Luhn leaf with one byte changed: i = i + 1 became i = i + 0 (hex/luhn.hex line 27); the author comment still says i + 1",
  leaf:{file:F+".wasm",source:F+".hex",bytes:bytes.length,sha256:j("/tmp/stuck-pack.json").sha256},
  v8_WebAssembly_validate:WebAssembly.validate(bytes),
  run_good_leaf:j("/tmp/stuck-good.json"),
  run_stuck_leaf:j("/tmp/stuck-bad.json"),
  zero_verify_wasm_leaf:{ok:v.ok,code:v.code,message:v.message,offset:v.offset,bytesHex:v.bytesHex,violatedInvariant:v.violatedInvariant},
  zero_equiv:{verdict:e.verdict,claim:e.claim,kind:f.kind,smallest_input_hex:f.input.hex,stopped:end.status+" ("+end.reason+", "+end.steps+" steps)",
    deciding:{line:end.deciding.source.line,text:end.deciding.source.text},context_lines:end.deciding.source.contextLines,
    loop_cycle_lines:f.location.pathTail.map((p)=>"L"+p.line+"x"+p.steps)}
};
fs.writeFileSync("receipts/stuck-loop.json",JSON.stringify(out,null,2).split(H).join("~")+"\n");'
echo "wrote receipts/stuck-loop.json"
