#!/bin/bash
# On a clean machine: Radar starts without Claude, installs the official one when asked, and waits for the person to sign in.
set -u
APP="$1"; U=http://127.0.0.1:47994; H=(-H x-radar:1 -H content-type:application/json)
tok() { echo "x-radar-token: $(cat tmp-data/radar/session.token 2>/dev/null)"; } # the API answers only with the secret of this run
state() { curl -s "${H[@]}" -H "$(tok)" $U/api/data | grep -o '"connect":{[^}]*}'; }
mkdir -p tmp-data
"$APP" --no-open --port 47994 --dir "$PWD/tmp-data" & PID=$!
sleep 6; echo "start: $(state)"
state | grep -q missing || { echo "expected no Claude here"; kill $PID; exit 1; }
curl -s "${H[@]}" -H "$(tok)" -d '{}' $U/api/claude/connect; echo
for i in $(seq 1 60); do sleep 4; s=$(state); case "$s" in *installing*) ;; *) break;; esac; done
echo "after install: $s"; sleep 8; s=$(state); echo "waiting for sign-in: $s"
kill $PID
case "$s" in *login*) exit 0;; *) exit 1;; esac
