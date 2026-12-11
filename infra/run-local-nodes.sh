#!/usr/bin/env bash
# Local-dev variant of setup-nodes.sh for macOS (and Linux without systemd).
#   bash infra/run-local-nodes.sh          # install if needed, start all three nodes
#   bash infra/run-local-nodes.sh stop     # stop them (SIGINT — clean fnn shutdown)
#   bash infra/run-local-nodes.sh status   # pids + last log line per node
# Same pinned fnn v0.10.1, same configs from infra/nodes/, data under ~/.araknet-nodes.
set -euo pipefail

BASE=${ARAKNET_BASE:-$HOME/.araknet-nodes}
REPO_DIR=$(cd "$(dirname "$0")/.." && pwd)
FNN_VERSION=v0.10.1
OS=$(uname -s); ARCH=$(uname -m); [ "$ARCH" = arm64 ] && ARCH=aarch64
case "$OS" in
  Darwin) FNN_TAR="fnn_${FNN_VERSION}-${ARCH}-darwin-portable.tar.gz"; CLI_ZIP="ckb-cli_v2.0.0_${ARCH}-apple-darwin.zip" ;;
  Linux)  FNN_TAR="fnn_${FNN_VERSION}-${ARCH}-linux-portable.tar.gz";  CLI_ZIP="" ;;
  *) echo "unsupported OS $OS" >&2; exit 1 ;;
esac
NODES="paymaster service reseller"

pids() { pgrep -f "$BASE/bin/fnn -c $BASE/$1/config.yml" || true; }

if [ "${1:-start}" = stop ]; then
  for n in $NODES; do p=$(pids "$n"); [ -n "$p" ] && kill -INT $p && echo "stopped $n ($p)"; done
  exit 0
fi
if [ "${1:-start}" = status ]; then
  for n in $NODES; do echo "$n: pid=$(pids "$n" | tr '\n' ' ')$(tail -1 "$BASE/$n/fnn.log" 2>/dev/null | cut -c1-110)"; done
  exit 0
fi

mkdir -p "$BASE/bin"

# fnn encrypts ckb/key at rest with this password (required since v0.10.x). Generated once.
if [ ! -f "$BASE/key-password" ]; then
  (umask 077; echo "FIBER_SECRET_KEY_PASSWORD=$(openssl rand -hex 16)" > "$BASE/key-password")
fi
. "$BASE/key-password"; export FIBER_SECRET_KEY_PASSWORD

if [ ! -x "$BASE/bin/fnn" ]; then
  echo "downloading ${FNN_TAR}..."
  curl -fsSL -o "/tmp/$FNN_TAR" "https://github.com/nervosnetwork/fiber/releases/download/${FNN_VERSION}/${FNN_TAR}"
  shasum -a 256 "/tmp/$FNN_TAR" | tee -a "$BASE/bin/CHECKSUMS"
  t=$(mktemp -d); tar -xzf "/tmp/$FNN_TAR" -C "$t"
  install -m 755 "$(find "$t" -name fnn -type f | head -1)" "$BASE/bin/fnn"
  [ "$OS" = Darwin ] && xattr -d com.apple.quarantine "$BASE/bin/fnn" 2>/dev/null || true
  rm -rf "$t" "/tmp/$FNN_TAR"
fi
"$BASE/bin/fnn" --version | grep -q "0\.10\.1" || { echo "fnn version mismatch — refusing" >&2; exit 1; }

if [ ! -x "$BASE/bin/ckb-cli" ] && [ -n "$CLI_ZIP" ]; then
  echo "downloading ${CLI_ZIP}..."
  curl -fsSL -o "/tmp/$CLI_ZIP" "https://github.com/nervosnetwork/ckb-cli/releases/download/v2.0.0/${CLI_ZIP}"
  t=$(mktemp -d); unzip -q "/tmp/$CLI_ZIP" -d "$t"
  install -m 755 "$(find "$t" -name ckb-cli -type f | head -1)" "$BASE/bin/ckb-cli"
  [ "$OS" = Darwin ] && xattr -d com.apple.quarantine "$BASE/bin/ckb-cli" 2>/dev/null || true
  rm -rf "$t" "/tmp/$CLI_ZIP"
fi

for n in $NODES; do
  d="$BASE/$n"
  mkdir -p "$d/ckb"; chmod 700 "$d"
  if [ ! -f "$d/ckb/key" ]; then (umask 077; openssl rand -hex 32 > "$d/ckb/key"); echo "generated key for $n"; fi
  chmod 600 "$d/ckb/key"
  cp "$REPO_DIR/infra/nodes/$n/config.yml" "$d/config.yml"
  if [ -z "$(pids "$n")" ]; then
    (cd "$d" && RUST_LOG=info nohup "$BASE/bin/fnn" -c "$d/config.yml" -d "$d" >> "$d/fnn.log" 2>&1 &)
    echo "started $n"
  else
    echo "$n already running (pid $(pids "$n"))"
  fi
done

sleep 3

# Record each node's listen multiaddr (peer id) for scripts/open-channels.mjs.
python3 - "$BASE" "$REPO_DIR/infra/peers.json" <<'PY'
import json, re, sys, pathlib
base, out = sys.argv[1], sys.argv[2]
peers = {}
for n in ["paymaster", "service", "reseller"]:
    log = pathlib.Path(base, n, "fnn.log").read_text(errors="ignore")
    m = re.findall(r"/ip4/127\.0\.0\.1/tcp/\d+/p2p/\w+", log)
    if m: peers[n] = m[-1]
pathlib.Path(out).write_text(json.dumps(peers, indent=2) + "\n")
print("peers.json:", json.dumps(peers))
PY

echo
echo "================  FUND THESE ADDRESSES (https://faucet.nervos.org, 10,000 CKB each)  ================"
for n in $NODES; do
  addr=$("$BASE/bin/ckb-cli" util key-info --privkey-path "$BASE/$n/ckb/key" 2>/dev/null | awk '/testnet/{print $NF; exit}')
  echo "  $n: ${addr:-"(install ckb-cli to derive the address)"}"
done
echo "======================================================================================================"
echo "Logs: $BASE/<node>/fnn.log · Next: node scripts/open-channels.mjs"
