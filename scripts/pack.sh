#!/usr/bin/env bash
# Concatenates the verbatim container header, one authored body and the closing `end` byte of the slot,
# then packs the framed hex into a .wasm with `zero pack`. No instruction is generated here:
# every byte is typed in hex/*.hex. Gap bytes between the body and 0x14e are the slot's 0x00 slack.
set -euo pipefail
cd "$(dirname "$0")/.."
ZERO="${ZERO:-$HOME/zero-cli/zero}"
names=("$@"); [ ${#names[@]} -gt 0 ] || names=($(ls hex/*.body.hex | xargs -n1 basename | sed 's/\.body\.hex$//'))
for n in "${names[@]}"; do
  { cat hex/_header.hex hex/$n.body.hex; echo "014e: 0b ; closing end of the 256-byte slot"; [ -f hex/$n.tail.hex ] && cat hex/$n.tail.hex; true; } > hex/$n.hex
  "$ZERO" pack --file hex/$n.hex --out wasm/$n.wasm >/tmp/pack-$n.json || { cat /tmp/pack-$n.json; exit 1; }
  "$ZERO" validate-wasm --wasm wasm/$n.wasm --target wasm32-core --require-padded > receipts/$n.validate.json || { cat receipts/$n.validate.json; exit 1; }
  "$ZERO" verify-wasm-leaf --wasm wasm/$n.wasm --target wasm32-core > receipts/$n.verify.json || { cat receipts/$n.verify.json; exit 1; }
  echo "$n: $(wc -c < wasm/$n.wasm) bytes, $(grep -o '"code": *"[a-z-]*"' receipts/$n.verify.json | head -1)"
done
