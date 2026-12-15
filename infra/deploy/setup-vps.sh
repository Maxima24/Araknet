#!/usr/bin/env bash
# setup-vps.sh — run ON the VPS as root (Ubuntu 22.04/24.04, x86_64 or arm64), from the
# unpacked code bundle that pack-for-vps.sh made:
#   tar -xzf araknet-code-<commit>.tar.gz && cd araknet
#   bash infra/deploy/setup-vps.sh --state /root/araknet-state-<stamp>.tar.gz [--domain demo.yourdomain.tld]
#
# Installs Node (pinned), Caddy and fnn v0.10.1 (checksums checked), creates the `araknet`
# user, copies the app to /opt/araknet/app, imports the migrated state (node identities and
# channels, ledger, model settings, .env, books baseline), builds the frontend, and runs
# everything under systemd: fnn-paymaster/service/reseller, araknet-backend (:3001) and
# araknet-frontend (:3000), both on 127.0.0.1 only, behind Caddy with automatic HTTPS.
# Firewall: SSH, 80, 443 and the paymaster's Fiber port 8228; node RPC never leaves 127.0.0.1.
#
# Re-running is safe: a state already imported is skipped; new code is copied, rebuilt and the
# app restarted. Nodes are restarted only if their config changed, and only once no payment
# is in flight.
#
# Options:
#   --state FILE           the araknet-state-*.tar.gz (required the first time)
#   --domain NAME          the site's name; default <ip-with-dashes>.sslip.io (HTTPS is required:
#                          the in-browser receipt check uses WebCrypto, which needs a secure page)
#   --email ADDRESS        contact for Let's Encrypt expiry notices (optional)
#   --public-ip IP         skip detecting the server's public IPv4
#   --skip-build           don't reinstall packages or rebuild the frontend
#   --replace-state        import a DIFFERENT state over an earlier one (only if the VPS nodes never ran)
#   --allow-live-snapshot  accept an inspection pack (testing only; never for the real cut-over)
#   --no-systemd           write everything but start nothing (container tests)
set -euo pipefail

SRC_DIR=$(cd "$(dirname "$0")/../.." && pwd)
. "$SRC_DIR/infra/deploy/lib.sh"
BASE=/opt/araknet; APP=$BASE/app; VAR=/var/lib/araknet; ETC=/etc/araknet
# The CKB JSON-RPC the nodes and browser wallets use: infra/ckb-rpc-cache answers the genesis block
# (which Fiber downloads on every channel funding) from memory and forwards the rest upstream.
CKB_RPC_PORT=8124
STATE=""; DOMAIN=""; EMAIL=""; PUBLIC_IP=""; SKIP_BUILD=0; REPLACE=0; ALLOW_LIVE=0; NO_SYSTEMD=0
while [ $# -gt 0 ]; do
  case "$1" in
    --state) STATE=$(readlink -f "$2"); shift ;;
    --domain) DOMAIN=$2; shift ;;
    --email) EMAIL=$2; shift ;;
    --public-ip) PUBLIC_IP=$2; shift ;;
    --skip-build) SKIP_BUILD=1 ;;
    --replace-state) REPLACE=1 ;;
    --allow-live-snapshot) ALLOW_LIVE=1 ;;
    --no-systemd) NO_SYSTEMD=1 ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) die "unknown option $1" ;;
  esac
  shift
done

[ "$(id -u)" = 0 ] || die "run as root (sudo bash $0 ...)"
grep -qi ubuntu /etc/os-release || warn "not Ubuntu — continuing, but only Ubuntu 22.04/24.04 is tested"
case "$(uname -m)" in
  x86_64)  NODE_TAR=node-$NODE_VERSION-linux-x64.tar.xz;   FNN_TAR=fnn_$FNN_VERSION-x86_64-linux-portable.tar.gz ;;
  aarch64) NODE_TAR=node-$NODE_VERSION-linux-arm64.tar.xz; FNN_TAR=fnn_$FNN_VERSION-aarch64-linux-portable.tar.gz ;;
  *) die "unsupported CPU $(uname -m)" ;;
esac
systemd_on() { [ "$NO_SYSTEMD" = 0 ]; }
as_araknet() { runuser -u araknet -- env HOME="$VAR" PATH="$BASE/node/bin:/usr/bin:/bin" NEXT_TELEMETRY_DISABLED=1 "$@"; }

# ---------------------------------------------------------------- packages
say "system packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq
apt-get install -y -qq curl ca-certificates xz-utils python3 sqlite3 rsync ufw gnupg build-essential logrotate >/dev/null
if ! command -v caddy >/dev/null; then
  say "Caddy (official apt repository)"
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt > /etc/apt/sources.list.d/caddy-stable.list
  chmod o+r /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list
  apt-get update -qq && apt-get install -y -qq caddy >/dev/null
fi

# A frontend build needs ~1.5 GB; small servers get a swap file.
if systemd_on && [ "$(awk '/MemTotal/{print $2}' /proc/meminfo)" -lt 3500000 ] && [ -z "$(swapon --show --noheadings)" ]; then
  say "adding a 2 GB swap file (less than 3.5 GB of memory)"
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ---------------------------------------------------------------- user and folders
id -u araknet >/dev/null 2>&1 || useradd --system --home-dir "$VAR" --shell /usr/sbin/nologin araknet
install -d -m 755 "$BASE" "$BASE/bin"
install -d -m 750 -o araknet -g araknet "$VAR"
install -d -m 700 "$ETC"

# ---------------------------------------------------------------- Node and fnn (pinned, verified)
if [ "$("$BASE/node/bin/node" --version 2>/dev/null)" != "$NODE_VERSION" ]; then
  say "Node $NODE_VERSION"
  fetch_verified "https://nodejs.org/dist/$NODE_VERSION/$NODE_TAR" "/tmp/$NODE_TAR" "$(node_sha256 "$NODE_TAR")"
  rm -rf "$BASE/node.new" && mkdir -p "$BASE/node.new"
  tar -xJf "/tmp/$NODE_TAR" -C "$BASE/node.new" --strip-components=1 && rm -f "/tmp/$NODE_TAR"
  rm -rf "$BASE/node" && mv "$BASE/node.new" "$BASE/node"
fi
for b in node npm npx; do ln -sf "$BASE/node/bin/$b" "/usr/local/bin/$b"; done
if ! "$BASE/bin/fnn" --version 2>/dev/null | grep -q "0\.10\.1"; then
  say "fnn $FNN_VERSION"
  fetch_verified "https://github.com/nervosnetwork/fiber/releases/download/$FNN_VERSION/$FNN_TAR" "/tmp/$FNN_TAR" "$(fnn_sha256 "$FNN_TAR")"
  t=$(mktemp -d); tar -xzf "/tmp/$FNN_TAR" -C "$t"
  install -m 755 "$(find "$t" -name fnn -type f | head -1)" "$BASE/bin/fnn"
  rm -rf "$t" "/tmp/$FNN_TAR"
  "$BASE/bin/fnn" --version | grep -q "0\.10\.1" || die "fnn version mismatch"
fi

# ---------------------------------------------------------------- app code
if [ "$SRC_DIR" != "$APP" ]; then
  say "copying the app to $APP"
  install -d -o araknet -g araknet "$APP"
  # state that lives in the app tree is never overwritten or deleted by a code update
  rsync -a --delete \
    --exclude .git --exclude node_modules --exclude .next \
    --exclude /backend/.env --exclude /backend/llm.local.json --exclude '/backend/araknet.db*' \
    --exclude /infra/channel-baseline.json --exclude /infra/peers.json \
    "$SRC_DIR/" "$APP/"
  chown -R araknet:araknet "$APP"
fi

# ---------------------------------------------------------------- migrated state
fnn_active() { systemd_on && systemctl is-active --quiet "fnn-$1" 2>/dev/null; }
if [ -n "$STATE" ]; then
  [ -f "$STATE" ] || die "no such file: $STATE"
  SUM=$(sha256_of "$STATE")
  if [ -f "$STATE.sha256" ]; then
    [ "$SUM" = "$(awk '{print $1}' "$STATE.sha256")" ] || die "the state tarball does not match $STATE.sha256 — copy it again"
  else
    warn "no $STATE.sha256 next to the tarball; compare by hand with the Mac's output: $SUM"
  fi
  if [ -f "$ETC/state-imported" ] && [ "$(cat "$ETC/state-imported")" = "$SUM" ]; then
    say "state already imported (sha256 ${SUM:0:12}…)"
  else
    if [ -f "$ETC/state-imported" ] && [ "$REPLACE" != 1 ]; then
      die "a different state was imported before. Refusing to overwrite live node data; --replace-state only if the VPS nodes never ran with it"
    fi
    for n in $NODES; do fnn_active "$n" && die "fnn-$n is running — stop the fnn services before importing state"; done
    say "importing the migrated state"
    T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
    tar -xzf "$STATE" -C "$T"
    S=$T/araknet-state
    [ -f "$S/MANIFEST.json" ] || die "not an araknet state pack (no MANIFEST.json)"
    python3 - "$S" "$ALLOW_LIVE" <<'PY' || exit 1
import hashlib, json, os, sys
root, allow_live = sys.argv[1], sys.argv[2] == "1"
m = json.load(open(os.path.join(root, "MANIFEST.json")))
if m.get("format") != "araknet-state/1": sys.exit("unknown state format")
if not m.get("consistent") and not allow_live:
    sys.exit("this is an INSPECTION pack (nodes were running when it was made). Make the real one with pack-for-vps.sh --stop")
for rel, f in m["files"].items():
    p = os.path.join(root, rel)
    if not os.path.isfile(p) or hashlib.sha256(open(p, "rb").read()).hexdigest() != f["sha256"]:
        sys.exit("file damaged or missing in the pack: " + rel)
print("manifest ok: %d files, commit %s, packed %s" % (len(m["files"]), m.get("repo_commit"), m.get("created_utc")))
PY
    for n in $NODES; do
      install -d -m 700 -o araknet -g araknet "$BASE/$n"
      rm -rf "${BASE:?}/$n/ckb" "${BASE:?}/$n/fiber"
      cp -R "$S/nodes/$n/ckb" "$S/nodes/$n/fiber" "$BASE/$n/"
      chown -R araknet:araknet "$BASE/$n"; chmod 700 "$BASE/$n/ckb"; chmod 600 "$BASE/$n/ckb/key"
    done
    install -m 600 -o root -g root "$S/key-password" "$ETC/key-password"
    # backend/.env allows trailing "# comments" (config.js strips them); systemd's EnvironmentFile
    # would keep them in the value, so rewrite it the way config.js reads it. Root-only at rest.
    (umask 077; python3 - "$S/backend/env" > "$ETC/backend.env" <<'PY'
import re, sys
for line in open(sys.argv[1]):
    m = re.match(r'^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*(?:#.*)?$', line.rstrip("\n"))
    if not m: continue
    v = re.sub(r'^["\']|["\']$', '', m.group(2))
    print('%s="%s"' % (m.group(1), v.replace('\\', '\\\\').replace('"', '\\"')))
PY
    )
    rm -f "$VAR/araknet.db-wal" "$VAR/araknet.db-shm"
    install -m 600 -o araknet -g araknet "$S/backend/araknet.db" "$VAR/araknet.db"
    install -m 600 -o araknet -g araknet "$S/backend/llm.local.json" "$VAR/llm.local.json"
    install -m 644 -o araknet -g araknet "$S/infra/channel-baseline.json" "$S/infra/peers.json" "$APP/infra/"
    echo "$SUM" > "$ETC/state-imported"
  fi
fi
[ -f "$ETC/state-imported" ] || die "no state imported yet — pass --state araknet-state-<stamp>.tar.gz"

# ---------------------------------------------------------------- node configs
CHANGED=""
for n in $NODES; do
  cfg=$BASE/$n/config.yml
  before=$(sha256_of "$cfg" 2>/dev/null || echo none)
  cp "$APP/infra/nodes/$n/config.yml" "$cfg.new"
  sed -i "s#^  rpc_url: .*#  rpc_url: \"http://127.0.0.1:$CKB_RPC_PORT/\"#" "$cfg.new" # the cache, not the public node
  if [ "$n" = paymaster ] && [ -f "$ETC/public-ip" ]; then apply_public_overlay "$cfg.new" "$(cat "$ETC/public-ip")"; fi
  mv "$cfg.new" "$cfg"; chown araknet:araknet "$cfg"
  [ "$before" = none ] || [ "$before" = "$(sha256_of "$cfg")" ] || CHANGED="$CHANGED $n"
done

# ---------------------------------------------------------------- build
if [ "$SKIP_BUILD" != 1 ]; then
  say "installing packages and building the frontend (a few minutes)"
  as_araknet npm ci --prefix "$APP/backend" --no-audit --no-fund --loglevel=error
  as_araknet npm ci --prefix "$APP/frontend" --no-audit --no-fund --loglevel=error
  as_araknet npm run build --prefix "$APP/frontend" > "$VAR/frontend-build.log" 2>&1 ||
    { tail -n 30 "$VAR/frontend-build.log"; die "frontend build failed (full log: $VAR/frontend-build.log)"; }
  [ -f "$APP/frontend/build/BUILD_ID" ] || die "the frontend build left no build/BUILD_ID (next.config.ts builds into build/)"
fi

# ---------------------------------------------------------------- systemd units
say "systemd units"
cat > /etc/systemd/system/araknet-ckb-rpc.service <<EOF
[Unit]
Description=Araknet CKB RPC cache (:$CKB_RPC_PORT, localhost) for the Fiber nodes and browser wallets
After=network-online.target
Wants=network-online.target

[Service]
User=araknet
Environment=PORT=$CKB_RPC_PORT HOST=127.0.0.1
ExecStart=$BASE/node/bin/node $APP/infra/ckb-rpc-cache/server.mjs
Restart=always
RestartSec=2
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
for n in $NODES; do
  cat > "/etc/systemd/system/fnn-$n.service" <<EOF
[Unit]
Description=Araknet Fiber node ($n, fnn $FNN_VERSION)
After=network-online.target araknet-ckb-rpc.service
Wants=network-online.target araknet-ckb-rpc.service

[Service]
User=araknet
ExecStart=$BASE/bin/fnn -c $BASE/$n/config.yml -d $BASE/$n
Environment=RUST_LOG=info
EnvironmentFile=$ETC/key-password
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
cat > /etc/systemd/system/araknet-backend.service <<EOF
[Unit]
Description=Araknet backend (:3001, localhost)
After=network-online.target fnn-paymaster.service fnn-service.service fnn-reseller.service
Wants=network-online.target fnn-paymaster.service fnn-service.service fnn-reseller.service

[Service]
User=araknet
WorkingDirectory=$APP/backend
EnvironmentFile=$ETC/backend.env
Environment=NODE_ENV=production PORT=3001 ARAKNET_DB=$VAR/araknet.db ARAKNET_LLM_STORE=$VAR/llm.local.json ARAKNET_RESELLERS=$VAR/resellers.json
ExecStart=$BASE/node/bin/node src/server.js
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/systemd/system/araknet-frontend.service <<EOF
[Unit]
Description=Araknet frontend (Next.js, :3000, localhost)
After=network-online.target araknet-backend.service
Wants=network-online.target

[Service]
User=araknet
WorkingDirectory=$APP/frontend
Environment=NODE_ENV=production BACKEND_URL=http://127.0.0.1:3001 NEXT_TELEMETRY_DISABLED=1
# next.config.ts sets output "standalone": next start warns about it but serves pages, public/
# and the /api proxy correctly (checked), and keeps static files where the build put them.
ExecStart=$BASE/node/bin/node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3000
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF
cat > /etc/logrotate.d/araknet-fnn <<EOF
$BASE/paymaster/fnn.log $BASE/service/fnn.log $BASE/reseller/fnn.log {
  weekly
  rotate 8
  compress
  missingok
  notifempty
  copytruncate
}
EOF

# ---------------------------------------------------------------- site name and Caddy
if [ -z "$PUBLIC_IP" ]; then
  PUBLIC_IP=$(curl -4 -fsS -m 8 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')
fi
echo "$PUBLIC_IP" > "$ETC/server-ip"
[ -n "$DOMAIN" ] || DOMAIN="$(echo "$PUBLIC_IP" | tr . -).sslip.io"
echo "$DOMAIN" > "$ETC/domain"
[ -f /etc/caddy/Caddyfile.dist ] || { [ -f /etc/caddy/Caddyfile ] && cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.dist; } || true
{
  if [ -n "$EMAIL" ]; then printf '{\n\temail %s\n}\n\n' "$EMAIL"; fi
  # /ckb-rpc: the browser wallet's chain access, through the cache (compressed by encode)
  printf '%s {\n\tencode zstd gzip\n\thandle /ckb-rpc {\n\t\treverse_proxy 127.0.0.1:%s\n\t}\n\thandle {\n\t\treverse_proxy 127.0.0.1:3000\n\t}\n}\n' "$DOMAIN" "$CKB_RPC_PORT"
  # Browser Fiber wallets (fiber-js) can only dial secure WebSocket: wss://fiber.<site> reaches the
  # paymaster's P2P port, which accepts WebSocket on the same port as TCP. With your own domain,
  # point fiber.<domain> at this server too; sslip.io names resolve on their own.
  printf '\nfiber.%s {\n\treverse_proxy 127.0.0.1:%s\n}\n' "$DOMAIN" "$P2P_PORT_PAYMASTER"
} > /etc/caddy/Caddyfile
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || die "Caddyfile did not validate"
# the backend tells browser wallets where the chain is, and reads the chain through the cache itself
mkdir -p /etc/systemd/system/araknet-backend.service.d
printf '[Service]\nEnvironment=PUBLIC_CKB_RPC_URL=https://%s/ckb-rpc CKB_RPC_URL=http://127.0.0.1:%s/\n' "$DOMAIN" "$CKB_RPC_PORT" \
  > /etc/systemd/system/araknet-backend.service.d/ckb-rpc.conf

if ! systemd_on; then
  say "--no-systemd: files written, nothing started"
  echo "  units: /etc/systemd/system/{araknet-ckb-rpc,fnn-paymaster,fnn-service,fnn-reseller,araknet-backend,araknet-frontend}.service"
  echo "  site:  https://$DOMAIN"
  exit 0
fi

# ---------------------------------------------------------------- firewall
say "firewall: SSH, 80, 443, Fiber $P2P_PORT_PAYMASTER"
SSH_PORT=$(echo "${SSH_CONNECTION:-}" | awk '{print $4}')
ufw allow "${SSH_PORT:-22}/tcp" >/dev/null
[ "${SSH_PORT:-22}" = 22 ] || ufw allow 22/tcp >/dev/null
ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow "$P2P_PORT_PAYMASTER/tcp" >/dev/null
ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null
ufw --force enable >/dev/null

# ---------------------------------------------------------------- start
systemctl daemon-reload
# the chain cache first: the nodes read the chain through it
systemctl enable araknet-ckb-rpc >/dev/null 2>&1; systemctl restart araknet-ckb-rpc
for _ in $(seq 1 30); do curl -fsS -m 2 "http://127.0.0.1:$CKB_RPC_PORT/health" >/dev/null 2>&1 && break; sleep 1; done
curl -fsS -m 2 "http://127.0.0.1:$CKB_RPC_PORT/health" >/dev/null 2>&1 || die "araknet-ckb-rpc did not start — journalctl -u araknet-ckb-rpc -n 30"
wait_rpc() { for _ in $(seq 1 60); do rpc "$(rpc_port "$1")" node_info '{}' >/dev/null 2>&1 && return 0; sleep 1; done; return 1; }
if [ -n "$CHANGED" ]; then
  say "node config changed for:$CHANGED — restarting them once no payment is in flight"
  systemctl stop araknet-backend 2>/dev/null || true
  ports=""; for n in $CHANGED; do fnn_active "$n" && ports="$ports $(rpc_port "$n")"; done
  # shellcheck disable=SC2086
  [ -z "$ports" ] || wait_quiet $ports || die "payments still in flight after 60 s; re-run later"
  for n in $CHANGED; do systemctl restart "fnn-$n"; done
fi
for n in $NODES; do
  systemctl enable --now "fnn-$n" >/dev/null 2>&1
  wait_rpc "$n" || die "fnn-$n did not answer on 127.0.0.1:$(rpc_port "$n") — see $BASE/$n/fnn.log"
  echo "  fnn-$n up"
done
systemctl enable araknet-backend araknet-frontend >/dev/null 2>&1
systemctl restart araknet-backend
for _ in $(seq 1 90); do curl -fsS -m 3 http://127.0.0.1:3001/api/health >/dev/null 2>&1 && break; sleep 1; done
systemctl restart araknet-frontend
systemctl enable caddy >/dev/null 2>&1; systemctl reload caddy 2>/dev/null || systemctl restart caddy

say "status"
curl -fsS -m 10 http://127.0.0.1:3001/api/status | python3 -c 'import json,sys
s=json.load(sys.stdin)
for n in s["nodes"]: print("  %-9s %s  channels ready: %s" % (n["role"], "online " if n["online"] else "OFFLINE", n["channelsReady"]))
print("  books balanced:", s["booksBalanced"])' || warn "backend not answering yet: journalctl -u araknet-backend -n 50"
echo
say "done — https://$DOMAIN (the certificate can take a minute on first start)"
echo "Next: bash $APP/infra/deploy/verify-deploy.sh https://$DOMAIN"
echo "Then (outward-facing, your call): bash $APP/infra/deploy/make-paymaster-public.sh"
