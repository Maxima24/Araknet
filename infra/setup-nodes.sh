#!/usr/bin/env bash
# Araknet node setup — run ON the VPS (Ubuntu 22.04+, x86_64 or aarch64) with sudo/root.
#   sudo bash infra/setup-nodes.sh
# Installs fnn v0.10.1 (version-pinned — v0.11-rc force-closes channels and migrates the DB
# one-way, issue #1796), generates one key per node, installs the three configs from this
# repo, starts three systemd services, and prints the faucet addresses.
# Idempotent: existing keys and binaries are kept.
set -euo pipefail

BASE=${ARAKNET_BASE:-/opt/araknet}
REPO_DIR=$(cd "$(dirname "$0")/.." && pwd)
FNN_VERSION=v0.10.1
case "$(uname -m)" in
  x86_64)  FNN_TAR="fnn_${FNN_VERSION}-x86_64-linux-portable.tar.gz";  CLI_TAR="ckb-cli_v2.0.0_x86_64-unknown-linux-gnu.tar.gz" ;;
  aarch64) FNN_TAR="fnn_${FNN_VERSION}-aarch64-linux-portable.tar.gz"; CLI_TAR="ckb-cli_v2.0.0_aarch64-unknown-linux-gnu.tar.gz" ;;
  *) echo "unsupported arch: $(uname -m)" >&2; exit 1 ;;
esac

mkdir -p "$BASE/bin"
id -u araknet >/dev/null 2>&1 || useradd --system --home "$BASE" --shell /usr/sbin/nologin araknet

# fnn encrypts ckb/key at rest with this password (required since v0.10.x). Generated once.
if [ ! -f "$BASE/key-password" ]; then
  (umask 077; echo "FIBER_SECRET_KEY_PASSWORD=$(openssl rand -hex 16)" > "$BASE/key-password")
fi
chown araknet:araknet "$BASE/key-password"

fetch() { # fetch <url> <tar> <binary-name> <dest>
  local url=$1 tar=$2 bin=$3 dest=$4 t
  [ -x "$dest" ] && return 0
  echo "downloading ${tar}..."
  curl -fsSL -o "/tmp/$tar" "$url/$tar"
  sha256sum "/tmp/$tar" | tee -a "$BASE/bin/CHECKSUMS"
  t=$(mktemp -d); tar -xzf "/tmp/$tar" -C "$t"
  install -m 755 "$(find "$t" -name "$bin" -type f | head -1)" "$dest"
  rm -rf "$t" "/tmp/$tar"
}
fetch "https://github.com/nervosnetwork/fiber/releases/download/${FNN_VERSION}" "$FNN_TAR" fnn "$BASE/bin/fnn"
fetch "https://github.com/nervosnetwork/ckb-cli/releases/download/v2.0.0" "$CLI_TAR" ckb-cli "$BASE/bin/ckb-cli"
"$BASE/bin/fnn" --version | grep -q "0\.10\.1" || { echo "fnn version mismatch — refusing to continue" >&2; exit 1; }

for n in paymaster service reseller; do
  d="$BASE/$n"
  mkdir -p "$d/ckb"
  if [ ! -f "$d/ckb/key" ]; then
    (umask 077; openssl rand -hex 32 > "$d/ckb/key")   # fnn refuses group/world-readable keys
    echo "generated key for $n"
  fi
  cp "$REPO_DIR/infra/nodes/$n/config.yml" "$d/config.yml"
  chown -R araknet:araknet "$d"; chmod 700 "$d"; chmod 600 "$d/ckb/key"

  cat > "/etc/systemd/system/fnn-$n.service" <<EOF
[Unit]
Description=Araknet Fiber node ($n, fnn v0.10.1)
After=network-online.target
Wants=network-online.target

[Service]
User=araknet
ExecStart=$BASE/bin/fnn -c $BASE/$n/config.yml -d $BASE/$n
Environment=RUST_LOG=info
EnvironmentFile=$BASE/key-password
StandardOutput=append:$BASE/$n/fnn.log
StandardError=inherit
KillSignal=SIGINT
TimeoutStopSec=45
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF
done

systemctl daemon-reload
for n in paymaster service reseller; do systemctl enable --now "fnn-$n"; done
sleep 5
systemctl --no-pager --legend=false list-units 'fnn-*' || true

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
for n in paymaster service reseller; do
  addr=$("$BASE/bin/ckb-cli" util key-info --privkey-path "$BASE/$n/ckb/key" | awk '/testnet/{print $NF; exit}')
  echo "  $n: $addr"
done
echo "======================================================================================================"
echo
echo "Next: verify balances on https://pudge.explorer.nervos.org, then from the repo root:"
echo "  node scripts/open-channels.mjs"
echo "Ops rules: quiesce (no pending TLCs) before any restart (#1791); backups are cold copies"
echo "of each node dir while stopped — never 'fnn --restore' (#1729)."
