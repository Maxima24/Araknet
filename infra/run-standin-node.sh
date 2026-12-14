#!/usr/bin/env bash
# A fourth fnn node on this machine that stands in for someone else's Fiber node: a user's own
# wallet (pays a wallet invoice, receives a payout) or an outside reseller (receives keysend
# commissions). It is NOT one of Araknet's three nodes, so the books treat its channel as outside.
#   bash infra/run-standin-node.sh          # start it (uses the fnn that run-local-nodes.sh installed)
#   bash infra/run-standin-node.sh stop     # stop it (SIGINT — clean fnn shutdown)
#   bash infra/run-standin-node.sh status   # pid, pubkey, listen address
# Data under ~/.araknet-nodes/standin; RPC on 127.0.0.1:8257, P2P on 127.0.0.1:8231.
set -euo pipefail

BASE=${ARAKNET_BASE:-$HOME/.araknet-nodes}
REPO_DIR=$(cd "$(dirname "$0")/.." && pwd)
D="$BASE/standin"
RPC=http://127.0.0.1:8257
pids() { pgrep -f "$BASE/bin/fnn -c $D/config.yml" || true; }
info() {
  curl -s -m 5 -X POST "$RPC" -H 'content-type: application/json' \
    -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[{}]}' |
    python3 -c 'import json,sys; r=json.load(sys.stdin)["result"]; print("pubkey", r["pubkey"])' 2>/dev/null || echo "not answering on $RPC"
  grep -oE "/ip4/127\.0\.0\.1/tcp/8231/p2p/\w+" "$D/fnn.log" 2>/dev/null | tail -1 | sed 's/^/listen /'
}

case "${1:-start}" in
  stop) p=$(pids); [ -n "$p" ] && kill -INT $p && echo "stopped standin ($p)"; exit 0 ;;
  status) echo "standin: pid=$(pids | tr '\n' ' ')"; info; exit 0 ;;
esac

[ -x "$BASE/bin/fnn" ] || { echo "run infra/run-local-nodes.sh first (it installs fnn v0.10.1)" >&2; exit 1; }
. "$BASE/key-password"; export FIBER_SECRET_KEY_PASSWORD
mkdir -p "$D/ckb"; chmod 700 "$D"
if [ ! -f "$D/ckb/key" ]; then (umask 077; openssl rand -hex 32 > "$D/ckb/key"); echo "generated key for standin"; fi
chmod 600 "$D/ckb/key"
cp "$REPO_DIR/infra/nodes/standin/config.yml" "$D/config.yml"
if [ -z "$(pids)" ]; then
  (cd "$D" && RUST_LOG=info nohup "$BASE/bin/fnn" -c "$D/config.yml" -d "$D" >> "$D/fnn.log" 2>&1 < /dev/null &)
  echo "started standin"
  sleep 4
else
  echo "standin already running (pid $(pids))"
fi
info
