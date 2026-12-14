#!/usr/bin/env bash
# Araknet reseller node — for a shop or agent who sells Araknet answer packs and earns 10% of
# every answer, paid to their own Fiber node over the CKB testnet. Mac or Linux.
#
#   bash reseller-node.sh setup "<araknet-address>" "<your shop name>"   # once
#   bash reseller-node.sh start      # start your node (and print what to send Araknet)
#   bash reseller-node.sh status     # running? connected? how much earned?
#   bash reseller-node.sh stop       # stop your node
#
# Everything lives in ~/araknet-reseller (change with ARAKNET_RESELLER_HOME). Your key and its
# password never leave this computer; Araknet only ever needs your node's public key.
set -euo pipefail

HOME_DIR=${ARAKNET_RESELLER_HOME:-$HOME/araknet-reseller}
FNN_VERSION=v0.10.1
CKB_RPC=https://testnet.ckbapp.dev/
FAUCET=https://faucet.nervos.org
MIN_CKB=110   # fnn makes the accepting side fund its part of a channel (100 CKB by default) + fees
RPC_PORT=8227
P2P_PORT=8228

say()  { printf '\033[1m==> %s\033[0m\n' "$*"; }
die()  { printf '\033[31mxx  %s\033[0m\n' "$*" >&2; exit 1; }
sha256_of() { if command -v sha256sum >/dev/null; then sha256sum "$1" | awk '{print $1}'; else shasum -a 256 "$1" | awk '{print $1}'; fi; }
command -v perl >/dev/null || die "perl is needed (it comes with macOS and most Linux systems)"
command -v curl >/dev/null || die "curl is needed"

rpc() { # rpc <method> [params-json]  → prints the JSON result
  local params=${2:-}; [ -n "$params" ] || params='{}'
  curl -fsS -m 10 -X POST "http://127.0.0.1:$RPC_PORT" -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$1\",\"params\":[$params]}"
}
pid_alive() { [ -f "$HOME_DIR/fnn.pid" ] && kill -0 "$(cat "$HOME_DIR/fnn.pid")" 2>/dev/null; }

# Reads node_info, list_peers, list_channels and the on-chain capacity (get_cells_capacity) JSON
# on stdin, one per line, and prints a summary, including the node's CKB testnet address
# (bech32m full format, computed here; checked against ckb-cli).
summary() {
  perl -MJSON::PP -e '
    my ($info, $peers, $chans, $cap) = map { decode_json($_)->{result} } grep { /\S/ } <STDIN>;
    my $min = $ENV{MIN_CKB};
    my $araknet_peer = $ENV{ARAKNET_PEER} // "";
    my $CH = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
    sub polymod { my $c = 1; for my $v (@_) { my $b = $c >> 25; $c = (($c & 0x1ffffff) << 5) ^ $v;
      my @g = (0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3);
      for my $i (0..4) { $c ^= $g[$i] if ($b >> $i) & 1 } } $c }
    sub address { my ($hrp, @bytes) = @_; my ($acc, $bits, @d) = (0, 0);
      for my $v (@bytes) { $acc = (($acc << 8) | $v) & 0xfff; $bits += 8;
        while ($bits >= 5) { $bits -= 5; push @d, ($acc >> $bits) & 31 } }
      push @d, ($acc << (5 - $bits)) & 31 if $bits;
      my @h = map { ord } split //, $hrp; my @e = ((map { $_ >> 5 } @h), 0, (map { $_ & 31 } @h));
      my $pm = polymod(@e, @d, 0, 0, 0, 0, 0, 0) ^ 0x2bc830a3;
      $hrp . "1" . join "", map { substr($CH, $_, 1) } (@d, map { ($pm >> 5 * (5 - $_)) & 31 } 0..5) }
    my $l = $info->{default_funding_lock_script};
    my %ht = (data => 0, type => 1, data1 => 2, data2 => 4);
    my @code = map { hex } (substr($l->{code_hash}, 2) =~ /../g);
    my @args = map { hex } (substr($l->{args}, 2) =~ /../g);
    my @payload = (0, @code, $ht{$l->{hash_type}}, @args);
    my $earned = 0; my $ready = 0;
    for my $c (@{ $chans->{channels} || [] }) {
      next unless ($c->{state}{state_name} // "") eq "ChannelReady"; $ready++;
      $earned += hex($c->{local_balance}) }
    my $connected = grep { index($_->{address} // "", $araknet_peer) >= 0 } @{ $peers->{peers} || [] };
    printf "  your node public key:  %s\n", $info->{pubkey};
    printf "  your testnet address:  %s\n", address("ckt", @payload);
    printf "  connected to Araknet:  %s\n", ($araknet_peer && $connected) ? "yes" : "no";
    printf "  channels ready:        %d\n", $ready;
    printf "  balance in channels:   %.4f CKB (testnet)\n", $earned / 1e8;
    my $onchain = $cap ? hex($cap->{capacity}) / 1e8 : -1;
    printf "  testnet CKB on chain:  %s\n", $onchain < 0 ? "(couldn\x27t read the CKB testnet right now)" : sprintf("%.2f", $onchain);
    if ($ready) { print "\n  You are set up: your share arrives with every answer your customers ask.\n" }
    elsif ($onchain >= $min) { print "\n  READY: send Araknet your node public key (the first line above).\n" }
    else { print "\n  NEXT: claim free testnet CKB for your testnet address at $ENV{FAUCET}\n",
                 "        (testnet coins are not real money). Then run \x27status\x27 until it shows\n",
                 "        at least $min CKB on chain, and send Araknet your node public key.\n" }
  '
}
show() {
  local info lock cap
  info=$(rpc node_info)
  lock=$(printf '%s' "$info" | perl -MJSON::PP -e 'print encode_json(decode_json(join "", <STDIN>)->{result}{default_funding_lock_script})')
  cap=$(curl -fsS -m 15 -X POST "$CKB_RPC" -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"get_cells_capacity\",\"params\":[{\"script\":$lock,\"script_type\":\"lock\"}]}" 2>/dev/null || echo '{}')
  ARAKNET_PEER=$(sed -n 's/.*\/p2p\/\(Qm[A-Za-z0-9]*\).*/\1/p' "$HOME_DIR/araknet-address" 2>/dev/null | head -1) \
  MIN_CKB=$MIN_CKB FAUCET=$FAUCET \
    summary < <(printf '%s\n' "$info"; rpc list_peers; echo; rpc list_channels '{"include_closed":false}'; echo; printf '%s\n' "$cap")
}

case "${1:-}" in
setup)
  ADDR=${2:-}; NAME=${3:-shop}
  [[ "$ADDR" =~ ^/ip4/[0-9.]+/tcp/[0-9]+/p2p/Qm[A-Za-z0-9]+$ ]] || die "the first argument is the Araknet address you were sent (it starts with /ip4/ and contains /p2p/)"
  NAME=$(printf '%s' "$NAME" | tr -cd 'A-Za-z0-9 _-' | cut -c1-24)
  mkdir -p "$HOME_DIR/bin" "$HOME_DIR/ckb"; chmod 700 "$HOME_DIR"
  OS=$(uname -s); ARCH=$(uname -m); [ "$ARCH" = arm64 ] && ARCH=aarch64
  case "$OS-$ARCH" in
    Darwin-aarch64) TAR=fnn_$FNN_VERSION-aarch64-darwin-portable.tar.gz; WANT=8562ae74db9182412f1bc5032f490a061b63aae22d9ce9038d0bfed340f518c8 ;;
    Darwin-x86_64)  TAR=fnn_$FNN_VERSION-x86_64-darwin-portable.tar.gz;  WANT=cf61e8023aca89d19b02a4a5d8faf328715501c9076a9cde7322c8402bf05be2 ;;
    Linux-x86_64)   TAR=fnn_$FNN_VERSION-x86_64-linux-portable.tar.gz;   WANT=a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7 ;;
    Linux-aarch64)  TAR=fnn_$FNN_VERSION-aarch64-linux-portable.tar.gz;  WANT=015241859f52abfd3d3c3debb4081f879b97fca73700ec007488c1468e34e06b ;;
    *) die "this kit covers Mac and Linux (found $OS $ARCH)" ;;
  esac
  if ! "$HOME_DIR/bin/fnn" --version 2>/dev/null | grep -q "0\.10\.1"; then
    say "downloading the Fiber node software ($TAR, official release)"
    T=$(mktemp -d)
    curl -fsSL --retry 3 -o "$T/$TAR" "https://github.com/nervosnetwork/fiber/releases/download/$FNN_VERSION/$TAR"
    [ "$(sha256_of "$T/$TAR")" = "$WANT" ] || { rm -rf "$T"; die "the download doesn't match the official checksum — stopped"; }
    tar -xzf "$T/$TAR" -C "$T"
    install -m 755 "$(find "$T" -name fnn -type f | head -1)" "$HOME_DIR/bin/fnn"
    [ "$OS" = Darwin ] && xattr -d com.apple.quarantine "$HOME_DIR/bin/fnn" 2>/dev/null || true
    rm -rf "$T"
  fi
  if [ ! -f "$HOME_DIR/ckb/key" ]; then
    (umask 077; openssl rand -hex 32 > "$HOME_DIR/ckb/key")
    say "created your node's key (it stays on this computer)"
  fi
  if [ ! -f "$HOME_DIR/key-password" ]; then
    echo "Choose a password for your key (at least 8 characters). Keep it safe; Araknet never asks for it."
    while :; do
      read -rsp "  password: " P1; echo; read -rsp "  again:    " P2; echo
      [ "$P1" = "$P2" ] && [ ${#P1} -ge 8 ] && break
      echo "  they don't match or are shorter than 8 characters — try again"
    done
    (umask 077; printf '%s' "$P1" > "$HOME_DIR/key-password"); unset P1 P2
  fi
  printf '%s\n' "$ADDR" > "$HOME_DIR/araknet-address"
  cat > "$HOME_DIR/config.yml" <<EOF
# Araknet reseller node (fnn $FNN_VERSION, CKB testnet). Written by reseller-node.sh.
fiber:
  listening_addr: "/ip4/127.0.0.1/tcp/$P2P_PORT"  # this computer only: we connect out to Araknet
  announced_node_name: "araknet-reseller-$NAME"
  bootnode_addrs:
    - "$ADDR"
    - "/ip4/54.179.226.154/tcp/8228/p2p/Qmes1EBD4yNo9Ywkfe6eRw9tG1nVNGLDmMud1xJMsoYFKy"
    - "/ip4/16.163.7.105/tcp/8228/p2p/QmdyQWjPtbK4NWWsvy8s69NGJaQULwgeQDT5ZpNDrTNaeV"
  announce_listening_addr: false
  chain: testnet
  scripts:
    - name: FundingLock
      script:
        code_hash: 0x6c67887fe201ee0c7853f1682c0b77c0e6214044c156c7558269390a8afa6d7c
        hash_type: type
        args: 0x
      cell_deps:
        - type_id:
            code_hash: 0x00000000000000000000000000000000000000000000000000545950455f4944
            hash_type: type
            args: 0x3cb7c0304fe53f75bb5727e2484d0beae4bd99d979813c6fc97c3cca569f10f6
        - cell_dep:
            out_point:
              tx_hash: 0x12c569a258dd9c5bd99f632bb8314b1263b90921ba31496467580d6b79dd14a7
              index: 0x0
            dep_type: code
    - name: CommitmentLock
      script:
        code_hash: 0x740dee83f87c6f309824d8fd3fbdd3c8380ee6fc9acc90b1a748438afcdf81d8
        hash_type: type
        args: 0x
      cell_deps:
        - type_id:
            code_hash: 0x00000000000000000000000000000000000000000000000000545950455f4944
            hash_type: type
            args: 0xf7e458887495cf70dd30d1543cad47dc1dfe9d874177bf19291e4db478d5751b
        - cell_dep:
            out_point:
              tx_hash: 0x12c569a258dd9c5bd99f632bb8314b1263b90921ba31496467580d6b79dd14a7
              index: 0x0
            dep_type: code
rpc:
  listening_addr: "127.0.0.1:$RPC_PORT"  # this computer only
ckb:
  rpc_url: "https://testnet.ckbapp.dev/"
services:
  - fiber
  - rpc
  - ckb
EOF
  chmod 600 "$HOME_DIR/config.yml"
  say "set up in $HOME_DIR — now run: bash $0 start"
  ;;

start)
  [ -f "$HOME_DIR/config.yml" ] || die "run setup first"
  if pid_alive; then say "already running (pid $(cat "$HOME_DIR/fnn.pid"))"; else
    (
      cd "$HOME_DIR"
      FIBER_SECRET_KEY_PASSWORD=$(cat "$HOME_DIR/key-password") RUST_LOG=info \
        nohup "$HOME_DIR/bin/fnn" -c "$HOME_DIR/config.yml" -d "$HOME_DIR" >> "$HOME_DIR/fnn.log" 2>&1 &
      echo $! > "$HOME_DIR/fnn.pid"
    )
    say "starting your node"
    for _ in $(seq 1 45); do rpc node_info >/dev/null 2>&1 && break; sleep 1; done
    rpc node_info >/dev/null 2>&1 || die "the node didn't start — the last lines of $HOME_DIR/fnn.log say why"
  fi
  rpc connect_peer "{\"address\":\"$(cat "$HOME_DIR/araknet-address")\",\"save\":true}" >/dev/null 2>&1 || true
  sleep 3
  show
  echo
  echo "  Keep this computer on and online while you want to earn."
  ;;

status)
  if pid_alive; then say "running (pid $(cat "$HOME_DIR/fnn.pid"))"; show; else say "not running — start it with: bash $0 start"; fi
  ;;

stop)
  if pid_alive; then
    kill -INT "$(cat "$HOME_DIR/fnn.pid")"
    for _ in $(seq 1 45); do pid_alive || break; sleep 1; done
    pid_alive && die "still stopping — run stop again in a minute"
    rm -f "$HOME_DIR/fnn.pid"; say "stopped. Your channel and earnings stay; start again any time."
  else say "not running"; fi
  ;;

*) sed -n '2,12p' "$0"; exit 1 ;;
esac
