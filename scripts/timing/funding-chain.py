#!/usr/bin/env python3
"""Where a channel opening's chain time went: for each funding transaction, the block CKB proposed
it in, the block it was committed in, and the block that gave it the 4 confirmations Fiber waits
for (CKB_TX_TRACING_CONFIRMATIONS), with their timestamps.

  python3 scripts/timing/funding-chain.py <tx hash>... [--sends recent.json...]

--sends: CKB RPC cache call lists (GET /recent on the server); the last send_transaction before
each proposal is taken as the moment the transaction was sent. Uses curl (the public node refuses
Python's default client) against testnet.ckb.dev, then testnet.ckbapp.dev.
"""
import json, subprocess, sys
from datetime import datetime, timezone

RPCS = ["https://testnet.ckb.dev/", "https://testnet.ckbapp.dev/"]
CONFIRMATIONS = 4


def rpc(method, params):
    body = json.dumps({"id": 1, "jsonrpc": "2.0", "method": method, "params": params})
    for url in RPCS:  # the next public node if one is slow or answers nothing
        out = subprocess.run(["curl", "-s", "-m", "10", "-H", "content-type: application/json", "-d", body, url],
                             capture_output=True, text=True).stdout
        try:
            return json.loads(out)["result"]
        except (ValueError, KeyError):
            continue
    raise SystemExit(f"no CKB node answered {method}")


args = sys.argv[1:]
hashes = [a for a in args if a.startswith("0x")]
sends = []
if "--sends" in args:
    for f in args[args.index("--sends") + 1:]:
        if f.startswith("0x"):
            break
        sends += [datetime.fromisoformat(e["at"].replace("Z", "+00:00")).timestamp()
                  for e in json.load(open(f)) if e["method"] == "send_transaction"]
fmt = lambda t: datetime.fromtimestamp(t, timezone.utc).strftime("%H:%M:%S")
stamp = lambda n: int(rpc("get_header_by_number", [hex(n)])["timestamp"], 16) / 1000

print("funding tx      proposed in            committed in            +4 blocks (Fiber's wait)   sent → proposed / committed / +4")
for h in hashes:
    st = rpc("get_transaction", [h, "0x1"])["tx_status"]
    if st["status"] != "committed":
        print(f"{h[:10]}…  {st['status']}")
        continue
    c = int(st["block_number"], 16)
    short_id = h[:22]  # a proposal names a transaction by the first 10 bytes of its hash
    p = None
    for n in range(c - 2, c - 12, -1):
        b = rpc("get_block_by_number", [hex(n)])
        if short_id in list(b["proposals"]) + [x for u in b["uncles"] for x in u["proposals"]]:
            p = n
            break
    pt, ct, rt = (stamp(p) if p else None), stamp(c), stamp(c + CONFIRMATIONS)
    sent = max([s for s in sends if s < (pt or ct)], default=None)
    line = (f"{h[:10]}…  {p or '?'} {fmt(pt) if pt else '?':8s}   {c} {fmt(ct)} (+{c - p if p else '?'} blocks)   "
            f"{c + CONFIRMATIONS} {fmt(rt)} (+{rt - ct:.0f} s)")
    if sent:
        line += f"   {fmt(sent)}: {pt - sent:.0f} s / {ct - sent:.0f} s / {rt - sent:.0f} s" if pt else ""
    print(line)
