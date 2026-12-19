#!/usr/bin/env bash
# Differential tests against the JS reference libraries. Needs validator, ibantools and codice-fiscale-js installed
# (test/suites.mjs resolves them from /tmp/refs by default; set REFS=/path/to/dir-with-node_modules to change).
set -euo pipefail
cd "$(dirname "$0")/.."
N="${1:-1000000}"
for n in luhn iban codice-fiscale e164 email json-depth utf8 gtin isbn10 ticket-shape ticket-check; do
  node test/diff.mjs "$n" "$N" 20261218 | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s);console.log(j.name.padEnd(15),String(j.inputs).padStart(8),"inputs",String(j.disagreements).padStart(3),"disagreements",j.seconds+"s")})'
done
node test/diff-ms.mjs 1000000 20261219 | cut -c1-200
