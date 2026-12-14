#!/usr/bin/env bash
# pack-for-vps.sh — run on the machine where the three nodes run today (this Mac).
# Packs everything a VPS needs to continue the SAME deployment: the three node identities and
# channel stores, the ledger, the model settings, backend/.env and the books baseline, plus a
# code bundle of the committed HEAD.
#
#   bash infra/deploy/pack-for-vps.sh            # inspection pack: nothing is stopped; the copy of
#                                                # the live node stores is NOT safe to deploy and is
#                                                # marked so (setup-vps.sh refuses it)
#   bash infra/deploy/pack-for-vps.sh --stop     # cut-over pack: stops the backend and the three nodes
#                                                # cleanly, packs, then locks the local node folders
#   options: --out DIR (default ~/araknet-migration) · --yes (skip the typed confirmation)
#
# !! The same node keys must never run in two places at once: two copies of a node sign
# !! different channel states and the channels can be lost. After --stop, do not start the
# !! local nodes again unless you roll back (infra/deploy/rollback-local.sh) BEFORE the VPS
# !! nodes have ever started.
set -euo pipefail

REPO_DIR=$(cd "$(dirname "$0")/../.." && pwd)
. "$REPO_DIR/infra/deploy/lib.sh"
BASE=${ARAKNET_BASE:-$HOME/.araknet-nodes}
OUT=$HOME/araknet-migration
STOP=0; YES=0
while [ $# -gt 0 ]; do
  case "$1" in
    --stop) STOP=1 ;;
    --yes) YES=1 ;;
    --out) OUT=$2; shift ;;
    -h|--help) sed -n '2,19p' "$0"; exit 0 ;;
    *) die "unknown option $1" ;;
  esac
  shift
done

DB=${ARAKNET_DB:-$REPO_DIR/backend/araknet.db}
LLM_STORE=${ARAKNET_LLM_STORE:-$REPO_DIR/backend/llm.local.json}
ENV_FILE=$REPO_DIR/backend/.env
PORT=$(sed -n 's/^PORT=\([0-9]*\).*/\1/p' "$ENV_FILE" 2>/dev/null | head -1); PORT=${PORT:-3001}

for f in "$BASE/key-password" "$DB" "$LLM_STORE" "$ENV_FILE" "$REPO_DIR/infra/channel-baseline.json" "$REPO_DIR/infra/peers.json"; do
  [ -f "$f" ] || die "missing $f"
done
for n in $NODES; do [ -f "$BASE/$n/ckb/key" ] && [ -d "$BASE/$n/fiber/store" ] || die "missing node data for $n under $BASE"; done
command -v sqlite3 >/dev/null || die "sqlite3 is needed to copy the ledger consistently"

# The node processes run-local-nodes.sh starts (it finds them by this exact command line).
node_pid() { pgrep -f "$BASE/bin/fnn -c $BASE/$1/config.yml" || true; }
# The backend: the process listening on $PORT whose working directory is this repo's backend.
backend_pid() {
  local pid cwd
  for pid in $(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null); do
    cwd=$(lsof -a -p "$pid" -d cwd -Fn 2>/dev/null | sed -n 's/^n//p' | head -1)
    if [ "$cwd" = "$REPO_DIR/backend" ] && ps -o command= -p "$pid" | grep -q "src/server.js"; then echo "$pid"; fi
  done
}
pending_rows() { sqlite3 -readonly "$DB" "SELECT COUNT(*) FROM payments WHERE status='PENDING'" 2>/dev/null || echo "?"; }
wait_gone() { for _ in $(seq 1 "$2"); do kill -0 "$1" 2>/dev/null || return 0; sleep 1; done; return 1; }

# Public facts for the manifest, read while the nodes are up.
declare -a PUBKEYS=()
for n in $NODES; do
  pk=$(rpc "$(rpc_port "$n")" node_info '{}' 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin)["pubkey"])' 2>/dev/null || echo "")
  PUBKEYS+=("$n=$pk")
done

if [ "$STOP" = 1 ]; then
  echo
  warn "CUT-OVER: this stops the local backend and the three Fiber nodes, packs them for the VPS,"
  warn "and moves the local node folders aside so they can't be started here by accident."
  warn "From then on the nodes live on the VPS only."
  if [ "$YES" != 1 ]; then
    printf 'Type MIGRATE to continue: '; read -r answer; [ "$answer" = MIGRATE ] || die "stopped; nothing changed"
  fi

  say "waiting for in-flight answers to settle (ledger rows PENDING: $(pending_rows))"
  for _ in $(seq 1 30); do [ "$(pending_rows)" = 0 ] && break; sleep 1; done
  bp=$(backend_pid)
  if [ -n "$bp" ]; then
    say "stopping the backend (pid $bp)"
    kill -TERM "$bp"; wait_gone "$bp" 20 || die "backend pid $bp did not exit"
  else
    warn "no backend found on :$PORT — continuing"
  fi
  [ "$(pending_rows)" = 0 ] || warn "$(pending_rows) payment row(s) still PENDING — crash-safe: the VPS backend's reconciler finishes them on start"

  say "waiting until no payment is in flight on any node (#1791)"
  ports=""; for n in $NODES; do [ -n "$(node_pid "$n")" ] && ports="$ports $(rpc_port "$n")"; done
  # shellcheck disable=SC2086
  [ -z "$ports" ] || wait_quiet $ports || die "TLCs still in flight after 60 s — nodes left running; restart the backend (cd backend && npm start) and try again later"

  for n in $NODES; do
    p=$(node_pid "$n")
    [ -z "$p" ] && { warn "$n was not running"; continue; }
    say "stopping $n (pid $p, SIGINT = clean fnn shutdown)"
    kill -INT "$p"; wait_gone "$p" 60 || die "$n (pid $p) did not exit within 60 s"
  done
  CONSISTENT=true
else
  warn "INSPECTION pack: the nodes keep running, so this copy of their stores is not consistent."
  warn "It is marked not deployable. For the real cut-over run with --stop."
  CONSISTENT=false
fi

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
COMMIT=$(git -C "$REPO_DIR" rev-parse --short HEAD)
NAME=araknet-state-$STAMP$([ "$CONSISTENT" = true ] || echo "-INSPECT-NOT-DEPLOYABLE")
(umask 077; mkdir -p "$OUT")
chmod 700 "$OUT"
STAGE=$(mktemp -d "$OUT/.stage.XXXXXX")
trap 'rm -rf "$STAGE"' EXIT
S=$STAGE/araknet-state
(umask 077; mkdir -p "$S/nodes" "$S/backend" "$S/infra")

say "copying node identities and channel stores"
for n in $NODES; do
  mkdir -p "$S/nodes/$n"
  cp -Rp "$BASE/$n/ckb" "$BASE/$n/fiber" "$S/nodes/$n/"
done
cp -p "$BASE/key-password" "$S/key-password"
say "copying the ledger (sqlite online backup: one consistent file)"
sqlite3 "$DB" ".backup '$S/backend/araknet.db'"
cp -p "$LLM_STORE" "$S/backend/llm.local.json"
cp -p "$ENV_FILE" "$S/backend/env"
cp -p "$REPO_DIR/infra/channel-baseline.json" "$REPO_DIR/infra/peers.json" "$S/infra/"

python3 - "$S" "$CONSISTENT" "$COMMIT" "$STAMP" "${PUBKEYS[@]}" <<'PY'
import hashlib, json, os, sys
root, consistent, commit, stamp, *pks = sys.argv[1:]
files = {}
for d, _, fs in os.walk(root):
    for f in fs:
        p = os.path.join(d, f)
        files[os.path.relpath(p, root)] = {"bytes": os.path.getsize(p), "sha256": hashlib.sha256(open(p, "rb").read()).hexdigest()}
json.dump({
    "format": "araknet-state/1",
    "created_utc": stamp,
    "consistent": consistent == "true",
    "repo_commit": commit,
    "fnn_version": "v0.10.1",
    "node_pubkeys": dict(x.split("=", 1) for x in pks),
    "files": files,
}, open(os.path.join(root, "MANIFEST.json"), "w"), indent=2)
PY

TAR=$OUT/$NAME.tar.gz
# no macOS extended attributes or ._ files: the VPS's GNU tar would warn about every one
TAR_FLAGS=""; tar --help 2>&1 | grep -q -- --no-mac-metadata && TAR_FLAGS="--no-xattrs --no-mac-metadata"
# shellcheck disable=SC2086
(umask 077; COPYFILE_DISABLE=1 tar $TAR_FLAGS -czf "$TAR" -C "$STAGE" araknet-state)
chmod 600 "$TAR"
(cd "$OUT" && sha256_of "$NAME.tar.gz" | awk -v f="$NAME.tar.gz" '{print $1"  "f}' > "$NAME.tar.gz.sha256")
chmod 600 "$TAR.sha256"

CODE=$OUT/araknet-code-$COMMIT.tar.gz
git -C "$REPO_DIR" archive --format=tar.gz --prefix=araknet/ -o "$CODE" HEAD
chmod 600 "$CODE"
if [ -n "$(git -C "$REPO_DIR" status --porcelain --untracked-files=no)" ]; then
  warn "uncommitted changes to tracked files are NOT in the code bundle (it is commit $COMMIT)"
fi

if [ "$STOP" = 1 ]; then
  LOCK=$BASE/MIGRATED-$STAMP
  mkdir -p "$LOCK"
  for n in $NODES; do mv "$BASE/$n" "$LOCK/$n"; done
  mv "$BASE/key-password" "$LOCK/key-password"
  cat > "$BASE/MIGRATED-TO-VPS.txt" <<EOF
The Araknet nodes were packed for the VPS at $STAMP ($NAME.tar.gz).
Their folders were moved to $LOCK so they can't be started here by accident.
Do NOT move them back once the VPS nodes have started: the same keys must never run twice.
Rollback (only if the VPS nodes never started): bash infra/deploy/rollback-local.sh $LOCK
EOF
fi

echo
say "packed"
echo "  state: $TAR ($(du -h "$TAR" | awk '{print $1}'), $(python3 -c "import json,sys; print(len(json.load(open(sys.argv[1]))['files']))" "$S/MANIFEST.json") files, consistent=$CONSISTENT)"
echo "  sha256: $(awk '{print $1}' "$TAR.sha256")"
echo "  code:  $CODE (commit $COMMIT)"
for x in "${PUBKEYS[@]}"; do echo "  node ${x%%=*}: ${x#*=}"; done
if [ "$STOP" = 1 ]; then
  echo
  warn "The local nodes are stopped and their folders moved to $BASE/MIGRATED-$STAMP."
  warn "Do not run infra/run-local-nodes.sh with the old keys again."
  echo
  echo "Next (docs/DEPLOY.md step 3):"
  echo "  scp '$TAR' '$TAR.sha256' '$CODE' root@<vps-ip>:/root/"
fi
