#!/bin/bash
# An older Radar updates itself from the published releases. usage: update.sh <Radar.exe | Radar.app/Contents/MacOS/radar-engine>, built with version 0.0.1
set -e
D=$(mktemp -d); [ -n "$WINDIR" ] && D=$(cygpath -m "$D")
# asked with the token of the workflow: GitHub limits questions without one, and its machines share the limit
curl -fsS -H "authorization: Bearer $GH_TOKEN" https://api.github.com/repos/JaimeGR23/radar/releases/latest > "$D/latest.json"; export RADAR_TEST_UPDATES="file:///${D#/}/latest.json"
tok() { echo "x-radar-token: $(cat "$D/radar/session.token" 2>/dev/null)"; } # the API answers only with the secret of this run
"$1" --no-open --port 47993 --dir "$D" > "$D/log" 2>&1 & P=$!
for i in $(seq 1 90); do sleep 2; S=$(curl -fs -H "$(tok)" http://127.0.0.1:47993/api/data | grep -o '"update":{[^}]*}' || true); case "$S" in *ready*|*error*|*move*|*private*|*latest*) break;; esac; done
kill $P || true; echo "$S"; sleep 2
[[ "$S" == *'"ready"'* ]]
"$1" --no-open --port 47994 --dir "$D" > "$D/log2" 2>&1 & P=$!
for i in $(seq 1 30); do sleep 1; V=$(curl -fs -H "$(tok)" http://127.0.0.1:47994/api/data | grep -o '"version":"[0-9.]*"' | tail -1 || true); [ -n "$V" ] && break; done
kill $P || true; echo "now $V"; [ -n "$V" ] && [[ "$V" != *0.0.1* ]]
