#!/usr/bin/env bash
# Deploys test/edge/ to Vercel (team beddatech, project zero-guard-edge-test) with THIS checkout packed as a tarball, then runs test/edge.mjs
# against it and writes receipts/edge-runtime.json. Needs VERCEL_TOKEN. Run as the repo owner with Node 25 (path below).
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH=/home/mwhit/.nvm/versions/node/v25.2.1/bin:$PATH
TEAM=team_6gnaawT2zt0M3xVbgd2oUcfO; NAME=zero-guard-edge-test
S=$(mktemp -d /tmp/zg-edge-XXXXXX)
npm pack --silent --pack-destination "$S" >/dev/null && mv "$S"/bedda-zero-guard-*.tgz "$S/zero-guard.tgz"
cp test/edge/middleware.js test/edge/index.html test/edge/package.json "$S/"
cd "$S"
# --force: the tarball keeps the same version, so without it Vercel can reuse a cached node_modules from an earlier run
# the CLI prints a JSON document when stdout is not a terminal
URL=$(vercel deploy --prod --yes --force --token "$VERCEL_TOKEN" --scope beddatech --name "$NAME" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).deployment.url))')
# new projects come with SSO protection; the test app serves nothing but validator answers
curl -s -X PATCH -H "Authorization: Bearer $VERCEL_TOKEN" -H 'Content-Type: application/json' "https://api.vercel.com/v9/projects/$NAME?teamId=$TEAM" -d '{"ssoProtection":null}' >/dev/null
sleep 5
cd - >/dev/null
echo "deployed: $URL"
node test/edge.mjs "$URL" receipts/edge-runtime.json
