# shellcheck shell=bash disable=SC2034
# Shared helpers for the deploy scripts. Sourced, not run (constants are used by the scripts).
# Pinned versions and their published sha256 (GitHub release asset digests / nodejs.org
# SHASUMS256.txt, read 2026-12-14). A download that doesn't match is refused.

FNN_VERSION=v0.10.1   # pinned: v0.11-rc force-closes channels and migrates the DB one-way (#1796)
fnn_sha256() { # fnn_sha256 <tarball-name>
  case "$1" in
    fnn_v0.10.1-x86_64-linux-portable.tar.gz)   echo a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7 ;;
    fnn_v0.10.1-aarch64-linux-portable.tar.gz)  echo 015241859f52abfd3d3c3debb4081f879b97fca73700ec007488c1468e34e06b ;;
    fnn_v0.10.1-x86_64-darwin-portable.tar.gz)  echo cf61e8023aca89d19b02a4a5d8faf328715501c9076a9cde7322c8402bf05be2 ;;
    fnn_v0.10.1-aarch64-darwin-portable.tar.gz) echo 8562ae74db9182412f1bc5032f490a061b63aae22d9ce9038d0bfed340f518c8 ;;
    *) return 1 ;;
  esac
}

NODE_VERSION=v24.24.0  # Node 24 LTS, the major the project is developed and tested on
node_sha256() { # node_sha256 <tarball-name>
  case "$1" in
    node-v24.24.0-linux-x64.tar.xz)   echo e18f625c59096773a08eabc889e41a9b44a265478ca3ad36441b66f8216dde17 ;;
    node-v24.24.0-linux-arm64.tar.xz) echo 1d72b6c0f94bed300f455af7a57c373b1b899cf6768c51176b336a200db5de31 ;;
    *) return 1 ;;
  esac
}

NODES="paymaster service reseller"
rpc_port() { case "$1" in paymaster) echo 8227 ;; service) echo 8237 ;; reseller) echo 8247 ;; esac; }
P2P_PORT_PAYMASTER=8228

say()  { printf '\033[1m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[33m!!  %s\033[0m\n' "$*" >&2; }
die()  { printf '\033[31mxx  %s\033[0m\n' "$*" >&2; exit 1; }

sha256_of() { if command -v sha256sum >/dev/null; then sha256sum "$1" | awk '{print $1}'; else shasum -a 256 "$1" | awk '{print $1}'; fi; }

# fetch_verified <url> <dest-file> <expected-sha256>
fetch_verified() {
  local url=$1 dest=$2 want=$3 got
  curl -fsSL --retry 3 -o "$dest" "$url" || die "download failed: $url"
  got=$(sha256_of "$dest")
  [ "$got" = "$want" ] || { rm -f "$dest"; die "checksum mismatch for $(basename "$dest") (got $got, want $want)"; }
}

# fnn JSON-RPC: rpc <port> <method> [params-json-object]; prints the "result" as JSON.
rpc() {
  local port=$1 method=$2 params=${3:-'{}'}
  curl -fsS -m 10 -X POST "http://127.0.0.1:$port" -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$method\",\"params\":[$params]}" |
    python3 -c 'import json,sys
r=json.load(sys.stdin)
if "error" in r: sys.stderr.write("rpc error: %s\n" % json.dumps(r["error"])); sys.exit(1)
print(json.dumps(r.get("result")))'
}

# Total value locked in TLCs on a node (shannons). 0 means nothing is in flight, which is the
# condition for a safe restart or copy (#1791).
tlcs_in_flight() {
  rpc "$1" list_channels '{}' | python3 -c 'import json,sys
cs=(json.load(sys.stdin) or {}).get("channels",[])
print(sum(int(c.get("offered_tlc_balance","0x0"),16)+int(c.get("received_tlc_balance","0x0"),16)+len(c.get("pending_tlcs") or []) for c in cs))'
}

# wait_quiet <port>...: wait up to 60 s until no TLCs are in flight on every given node.
wait_quiet() {
  local p n
  for _ in $(seq 1 60); do
    n=0
    for p in "$@"; do n=$((n + $(tlcs_in_flight "$p" 2>/dev/null || echo 1))); done
    [ "$n" -eq 0 ] && return 0
    sleep 1
  done
  return 1
}

# Rewrite a paymaster config.yml (in place) so the node listens on all interfaces and
# announces <public-ip>. Idempotent. The RPC listener (127.0.0.1:8227) is not touched.
apply_public_overlay() { # apply_public_overlay <config.yml> <public-ip>
  python3 - "$1" "$2" "$P2P_PORT_PAYMASTER" <<'PY'
import re, sys
path, ip, port = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(path).read()
s = re.sub(r'(?m)^(\s*)listening_addr: "/ip4/[0-9.]+/tcp/%s".*$' % port,
           r'\1listening_addr: "/ip4/0.0.0.0/tcp/%s"  # public (infra/deploy/make-paymaster-public.sh)' % port, s, count=1)
s = re.sub(r'(?m)^(\s*)announce_listening_addr: \w+.*$', r'\1announce_listening_addr: true  # public', s, count=1)
# drop any address lines we wrote before, then add the current one right after "announced_addrs:"
s = re.sub(r'(?m)^\s*- "/ip4/[0-9.]+/tcp/%s"  # araknet-public\n' % port, '', s)
s, n = re.subn(r'(?m)^(\s*)announced_addrs:.*$',
               lambda m: '%sannounced_addrs:\n%s  - "/ip4/%s/tcp/%s"  # araknet-public' % (m.group(1), m.group(1), ip, port), s, count=1)
if n != 1: sys.exit("announced_addrs not found in " + path)
open(path, "w").write(s)
PY
}
