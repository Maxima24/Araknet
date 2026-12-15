#!/usr/bin/env bash
# make-paymaster-public.sh — run ON the VPS as root, after setup-vps.sh.
#
#   bash infra/deploy/make-paymaster-public.sh [--public-ip IP]
#       The paymaster listens on 0.0.0.0:8228 and announces <ip>:8228, so outside Fiber nodes
#       (an outside reseller, a user's wallet) can connect to it. Restarts the paymaster only
#       once no payment is in flight, then reconnects to the public bootnodes. Its channels with
#       the service and reseller nodes stay private. Kept across later setup-vps.sh runs.
#
#   bash infra/deploy/make-paymaster-public.sh open-channel --pubkey <hub-pubkey> --address <hub-multiaddr> --ckb <amount>
#       Opens a PUBLIC channel from the paymaster to a hub on the Fiber network, funded from
#       the paymaster's on-chain testnet CKB. Outward-facing (visible on chain and in the
#       network graph): asks you to type OPEN first. Waits until the channel is ready.
#
#   bash infra/deploy/make-paymaster-public.sh open-channel --pubkey <reseller-pubkey> --ckb <amount> [--private]
#       Same, for an outside reseller who has connected to us (no --address needed then).
set -euo pipefail

APP=/opt/araknet/app; BASE=/opt/araknet; ETC=/etc/araknet
. "$APP/infra/deploy/lib.sh"
PM=$(rpc_port paymaster)
[ "$(id -u)" = 0 ] || die "run as root"

if [ "${1:-}" = open-channel ]; then
  shift; PUBKEY=""; ADDRESS=""; CKB=""; PUBLIC=true
  while [ $# -gt 0 ]; do
    case "$1" in
      --pubkey) PUBKEY=$2; shift ;;
      --address) ADDRESS=$2; shift ;;
      --ckb) CKB=$2; shift ;;
      --private) PUBLIC=false ;;
      *) die "unknown option $1" ;;
    esac
    shift
  done
  [[ "$PUBKEY" =~ ^(0x)?[0-9a-fA-F]{66}$ ]] || die "--pubkey must be the peer's 33-byte node pubkey (hex)"
  [[ "$CKB" =~ ^[0-9]+$ ]] && [ "$CKB" -ge 100 ] || die "--ckb must be a whole number ≥ 100 (most nodes auto-accept from 100 CKB)"
  [ -f "$ETC/public-ip" ] || warn "the paymaster isn't public yet (run this script without arguments first)"
  echo
  warn "This opens a $([ "$PUBLIC" = true ] && echo PUBLIC || echo private) Fiber channel from the paymaster to $PUBKEY,"
  warn "locking $CKB testnet CKB from the paymaster's on-chain wallet. It is visible on chain$([ "$PUBLIC" = true ] && echo " and in the Fiber network graph")."
  printf 'Type OPEN to continue: '; read -r answer; [ "$answer" = OPEN ] || die "stopped; nothing changed"
  if [ -n "$ADDRESS" ]; then
    say "connecting to $ADDRESS"
    rpc "$PM" connect_peer "{\"address\":\"$ADDRESS\",\"save\":true}" >/dev/null || warn "connect_peer failed (may already be connected)"
    sleep 3
  fi
  rpc "$PM" list_peers '{}' | python3 -c 'import json,sys
pk=sys.argv[1].lower().removeprefix("0x")
ps=(json.load(sys.stdin) or {}).get("peers",[])
sys.exit(0 if any(str(p.get("pubkey","")).lower().removeprefix("0x")==pk for p in ps) else 1)' "$PUBKEY" ||
    die "not connected to $PUBKEY — give --address, or ask the peer to connect to us first"
  AMOUNT=$(printf '0x%x' $((CKB * 100000000)))
  say "opening the channel ($CKB CKB, public=$PUBLIC)"
  TMP_ID=$(rpc "$PM" open_channel "{\"pubkey\":\"$PUBKEY\",\"funding_amount\":\"$AMOUNT\",\"public\":$PUBLIC}" |
    python3 -c 'import json,sys; print(json.load(sys.stdin)["temporary_channel_id"])')
  echo "  temporary channel id: $TMP_ID"
  say "waiting for the funding transaction to confirm (usually a few minutes)"
  for _ in $(seq 1 120); do
    line=$(rpc "$PM" list_channels "{\"pubkey\":\"$PUBKEY\"}" | python3 -c 'import json,sys
cs=(json.load(sys.stdin) or {}).get("channels",[])
cs.sort(key=lambda c: int(c.get("created_at","0x0"),16))
c=cs[-1] if cs else {}
st=(c.get("state") or {}).get("state_name","?")
op=c.get("channel_outpoint") or ""
print(st, c.get("channel_id",""), op, c.get("failure_detail") or "")')
    # shellcheck disable=SC2086
    set -- $line
    case "${1:-}" in
      ChannelReady) say "ready: channel $2"; echo "  funding outpoint: $3 (tx hash = first 66 characters; look it up on the CKB testnet explorer)"; exit 0 ;;
      Closed) die "the channel failed to open: ${*:4}" ;;
    esac
    sleep 5
  done
  die "not ready after 10 minutes — check: rpc list_channels on 127.0.0.1:$PM, and $BASE/paymaster/fnn.log"
fi

# ---------------------------------------------------------------- go public
PUBLIC_IP=""
[ "${1:-}" = --public-ip ] && PUBLIC_IP=${2:-}
[ -n "$PUBLIC_IP" ] || PUBLIC_IP=$(cat "$ETC/server-ip" 2>/dev/null || true)
[[ "$PUBLIC_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "no public IPv4 known — pass --public-ip"
ufw status 2>/dev/null | grep -q "^$P2P_PORT_PAYMASTER/tcp" || warn "ufw doesn't list $P2P_PORT_PAYMASTER/tcp — setup-vps.sh opens it; check your provider's firewall too"

say "paymaster: listen on 0.0.0.0:$P2P_PORT_PAYMASTER, announce $PUBLIC_IP"
echo "$PUBLIC_IP" > "$ETC/public-ip"
apply_public_overlay "$BASE/paymaster/config.yml" "$PUBLIC_IP"
chown araknet:araknet "$BASE/paymaster/config.yml"

say "pausing the backend and waiting until no payment is in flight (#1791)"
systemctl stop araknet-backend
trap 'systemctl start araknet-backend' EXIT
wait_quiet "$PM" || die "payments still in flight after 60 s; nothing restarted (config is updated, re-run later)"
systemctl restart fnn-paymaster
for _ in $(seq 1 60); do rpc "$PM" node_info '{}' >/dev/null 2>&1 && break; sleep 1; done
for addr in $(sed -n 's/^ *- "\(\/ip4\/[^"]*\/p2p\/[^"]*\)".*/\1/p' "$BASE/paymaster/config.yml"); do
  rpc "$PM" connect_peer "{\"address\":\"$addr\"}" >/dev/null 2>&1 || true
done
sleep 5
# The "pay from your own wallet" screen shows this address so a wallet can connect to us.
ADDR=$(rpc "$PM" node_info '{}' | python3 -c 'import json,sys
a=(json.load(sys.stdin) or {}).get("addresses") or []
print(next((x for x in a if x.startswith("/ip4/%s/" % sys.argv[1])), ""))' "$PUBLIC_IP" 2>/dev/null || true)
if [ -n "$ADDR" ]; then
  sed -i '/^PUBLIC_NODE_ADDRESS=/d; /^PUBLIC_WSS_ADDRESS=/d' "$ETC/backend.env"
  echo "PUBLIC_NODE_ADDRESS=\"$ADDR\"" >> "$ETC/backend.env"
  # Browser wallets dial secure WebSocket through Caddy's fiber.<site> (setup-vps.sh).
  DOMAIN=$(cat "$ETC/domain" 2>/dev/null || true)
  [ -n "$DOMAIN" ] && echo "PUBLIC_WSS_ADDRESS=\"/dns4/fiber.$DOMAIN/tcp/443/wss/p2p/${ADDR##*/p2p/}\"" >> "$ETC/backend.env"
else
  warn "the paymaster announced no address yet: the wallet screen shows none until this is re-run"
fi
systemctl start araknet-backend; trap - EXIT

rpc "$PM" node_info '{}' | python3 -c 'import json,sys
i=json.load(sys.stdin)
print("  pubkey:    ", i["pubkey"])
print("  addresses: ", ", ".join(i.get("addresses") or []) or "(none announced yet)")
print("  peers:     ", int(i.get("peers_count","0x0"),16))'
echo
say "the paymaster is reachable at /ip4/$PUBLIC_IP/tcp/$P2P_PORT_PAYMASTER"
echo "Its full address for others (give this to the outside reseller): the 'addresses' line above."
echo "Optional, outward-facing: open a public channel to a hub —"
echo "  bash $APP/infra/deploy/make-paymaster-public.sh open-channel --pubkey <hub-pubkey> --address <hub-multiaddr> --ckb 500"
