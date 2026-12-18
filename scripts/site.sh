#!/usr/bin/env bash
# Stages the "Try to hang it" playground as a plain static site in .site/ (index.html + src/) and deploys it.
# Static staging matters: deploying the repo root makes Vercel detect src/index.js as an Express entrypoint.
# Usage: scripts/site.sh stage | scripts/site.sh deploy   (deploy needs VERCEL_TOKEN and the beddatech scope)
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .site/src && mkdir -p .site/src
sed "s#'../src/index.js'#'./src/index.js'#" demo/index.html > .site/index.html
cp src/index.js src/core.js src/embedded.js .site/src/
printf '%s\n' '{ "cleanUrls": true, "headers": [{ "source": "/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=300" }] }] }' > .site/vercel.json
[ "${1:-stage}" = deploy ] && (cd .site && vercel deploy --prod --yes --scope beddatech --name zero-guard --token "$VERCEL_TOKEN")
true
