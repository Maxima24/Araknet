#!/usr/bin/env bash
# rollback-local.sh — undo pack-for-vps.sh --stop on this machine, ONLY if the VPS nodes never
# started (or were stopped and disabled before they made or received a single payment).
#   bash infra/deploy/rollback-local.sh ~/.araknet-nodes/MIGRATED-<stamp>
# Moves the node folders and key password back, then starts the nodes and tells you how to
# start the backend. The ledger was copied, never moved, so it is still in backend/.
set -euo pipefail

REPO_DIR=$(cd "$(dirname "$0")/../.." && pwd)
. "$REPO_DIR/infra/deploy/lib.sh"
BASE=${ARAKNET_BASE:-$HOME/.araknet-nodes}
LOCK=${1:-}
[ -n "$LOCK" ] && [ -d "$LOCK" ] || die "usage: rollback-local.sh <the MIGRATED-<stamp> folder under $BASE>"
for n in $NODES; do [ -d "$LOCK/$n" ] || die "$LOCK/$n missing"; [ -e "$BASE/$n" ] && die "$BASE/$n already exists — refusing to overwrite"; done

warn "Rolling back means the nodes run HERE again. If the VPS nodes ever ran with these keys after"
warn "the pack, stop here: the copies have diverged and running both loses channels."
printf 'Are the VPS fnn services stopped AND did they never run? Type ROLLBACK to continue: '
read -r answer; [ "$answer" = ROLLBACK ] || die "stopped; nothing changed"

for n in $NODES; do mv "$LOCK/$n" "$BASE/$n"; done
mv "$LOCK/key-password" "$BASE/key-password"
rmdir "$LOCK" 2>/dev/null || true
rm -f "$BASE/MIGRATED-TO-VPS.txt"
bash "$REPO_DIR/infra/run-local-nodes.sh"
echo
say "nodes restored here. Start the backend: (cd '$REPO_DIR/backend' && npm start)"
