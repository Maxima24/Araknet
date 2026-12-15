#!/usr/bin/env bash
# verify-deploy.sh — check a deployed Araknet from anywhere (the Mac or the VPS).
#   bash infra/deploy/verify-deploy.sh https://<domain>          # read-only checks, costs nothing
#   bash infra/deploy/verify-deploy.sh https://<domain> --paid   # also asks one real question:
#        a new visitor's starter answer (1 answer = 0.1 testnet CKB paid over Fiber, plus one
#        cheap model call), then recomputes sha256(preimage) = payment hash on its receipt.
# Exit status 0 only if every check passes.
set -uo pipefail

URL=${1:-}; PAID=${2:-}
[[ "$URL" =~ ^https:// ]] || { echo "usage: verify-deploy.sh https://<domain> [--paid]" >&2; exit 2; }
URL=${URL%/}
FAILS=0
ok()  { printf '  \033[32mPASS\033[0m  %s\n' "$*"; }
bad() { printf '  \033[31mFAIL\033[0m  %s\n' "$*"; FAILS=$((FAILS + 1)); }
get() { curl -fsS -m 20 "$URL$1"; }

echo "Checking $URL"
# A valid certificate is part of the check (no -k): Verify in the browser needs a secure page.
if page=$(get /); then
  grep -q "Araknet" <<<"$page" && ok "landing page over HTTPS (certificate valid)" || bad "landing page loads but doesn't mention Araknet"
else
  bad "landing page: $(curl -sS -o /dev/null -m 20 "$URL/" 2>&1 | head -1)"
fi
code=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "$URL/status"); [ "$code" = 200 ] && ok "/status page" || bad "/status page returned $code"
code=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "$URL/chat");   [ "$code" = 200 ] && ok "/chat page" || bad "/chat page returned $code"

if status=$(get /api/status); then
  python3 - "$status" <<'PY' && ok "all three nodes online, books balanced" || bad "status: see above"
import json, sys
s = json.loads(sys.argv[1]); good = True
for n in s["nodes"]:
    print("        %-9s %-8s channels ready: %s" % (n["role"], "online" if n["online"] else "OFFLINE", n["channelsReady"]))
    good &= bool(n["online"])
a = s.get("answers") or {}
print("        books balanced: %s · answers settled: %s · median settle: %s ms" % (s.get("booksBalanced"), a.get("settled"), a.get("medianSettleMs")))
sys.exit(0 if good and s.get("booksBalanced") is True else 1)
PY
else
  bad "/api/status not answering"
fi
code=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "$URL/api/health"); [ "$code" = 200 ] && ok "/api/health (nodes up, no payment left pending)" || bad "/api/health returned $code"
tip=$(curl -s -m 20 -H 'content-type: application/json' -d '{"id":1,"jsonrpc":"2.0","method":"get_tip_block_number","params":[]}' "$URL/ckb-rpc" | python3 -c 'import json,sys; print(int(json.load(sys.stdin)["result"],16))' 2>/dev/null)
[ -n "$tip" ] && ok "/ckb-rpc (the wallet's chain access, cached) at block $tip" || bad "/ckb-rpc did not answer a CKB call"

if [ "$PAID" = --paid ]; then
  echo "Paid check (one starter answer)"
  USER_ID="verify_$(date +%s)_$RANDOM"
  post() { curl -fsS -m 90 -X POST "$URL$1" -H 'content-type: application/json' -d "$2"; }
  if w=$(post /api/welcome "{\"userId\":\"$USER_ID\"}") && python3 -c 'import json,sys; sys.exit(0 if json.loads(sys.argv[1]).get("granted",0)>0 else 1)' "$w"; then
    ok "starter answers granted"
    t0=$(python3 -c 'import time; print(time.time())')
    if a=$(post /api/ask "{\"userId\":\"$USER_ID\",\"sessionId\":\"$USER_ID\",\"messageN\":1,\"question\":\"Reply with one word: ready\"}"); then
      python3 - "$a" "$t0" <<'PY' && ok "paid answer settled over Fiber" || bad "paid answer"
import json, sys, time
a = json.loads(sys.argv[1]); r = a.get("receipt") or {}
print("        answer: %r · settle %s ms · round trip %.1f s" % ((a.get("answer") or "")[:60], r.get("latencyMs"), time.time() - float(sys.argv[2])))
sys.exit(0 if r.get("paymentHash") else 1)
PY
      if rc=$(get "/api/receipts?userId=$USER_ID"); then
        python3 - "$rc" <<'PY' && ok "receipt verifies: sha256(preimage) = payment hash" || bad "receipt check"
import hashlib, json, sys
rows = [r for r in json.loads(sys.argv[1])["receipts"] if r.get("role") == "answer" and r.get("preimage")]
if not rows: sys.exit(1)
r = rows[0]; pre = r["preimage"].removeprefix("0x"); h = r["payment_hash"].removeprefix("0x").lower()
sys.exit(0 if hashlib.sha256(bytes.fromhex(pre)).hexdigest() == h else 1)
PY
      else bad "receipts not readable"; fi
    else
      bad "ask failed: $a"
    fi
  else
    bad "welcome refused (already used from this address today, or the daily limit): ${w:-no response}"
  fi
fi

echo
if [ "$FAILS" = 0 ]; then
  echo "All checks passed. Next:"
  echo "  1. put the link in evidence/links.json as demo_url (\"$URL\") and commit it"
  echo "  2. make the paymaster public: bash /opt/araknet/app/infra/deploy/make-paymaster-public.sh (on the VPS)"
  echo "  3. send the outside reseller infra/reseller-kit/ and the paymaster's address"
else
  echo "$FAILS check(s) failed. On the VPS: systemctl status 'fnn-*' araknet-backend araknet-frontend caddy;"
  echo "journalctl -u araknet-backend -n 80; tail -n 80 /opt/araknet/paymaster/fnn.log"
fi
exit $((FAILS > 0))
