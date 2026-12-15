#!/usr/bin/env python3
"""Summarise the chain calls of one channel opening from the CKB RPC cache's call list.

  ssh <server> 'curl -s http://127.0.0.1:8124/recent' > recent.json
  python3 scripts/timing/rpc-calls.py recent.json [--list]

The opening is taken from the browser's last genesis-block call (every funding build starts with
it) to its first send_transaction after that, so read the list right after the opening. Calls the
nodes make only to watch the chain every second (get_tip_block_number, get_transactions) are left
out of the list; everything else from the nodes in that window is included.
"""
import json, sys
from datetime import datetime

POLL = {"get_tip_block_number", "get_transactions"}
calls = json.load(open(sys.argv[1]))
ts = lambda e: datetime.fromisoformat(e["at"].replace("Z", "+00:00")).timestamp()
browser = [e for e in calls if e["who"] == "browser"]
# the opening: the browser's last genesis-block call (every funding build starts with it; a
# cooperative close doesn't fetch it) up to its first send_transaction after that
start_i = max(i for i, e in enumerate(browser) if e["method"] == "get_block_by_number")
send_i = next(i for i in range(start_i, len(browser)) if browser[i]["method"] == "send_transaction")
t0, t1 = ts(browser[start_i]), ts(browser[send_i])
window = [e for e in calls if t0 - 0.05 <= ts(e) <= t1 + 0.05 and not (e["who"] == "node" and e["method"] in POLL)]
print(f"opening: browser's genesis call at {browser[start_i]['at']}, send_transaction {t1 - t0:.1f} s later")
for who in ("browser", "node"):
    mine = [e for e in window if e["who"] == who]
    mem = [e for e in mine if e.get("cached")]
    up = [e for e in mine if not e.get("cached")]
    avg = sum(e["ms"] for e in up) / len(up) if up else 0
    print(f"  {who:7s}: {len(mine):3d} calls, {len(mem):3d} from memory, {len(up):3d} to the public node (avg {avg:.0f} ms at the server)")
if "--list" in sys.argv:
    for e in window:
        print(f'{ts(e) - t0:6.2f}  {e["who"]:7s} {e["ms"]:5d} ms  {e["method"][:40]:40s} {e.get("tag", "")}{"  memory" if e.get("cached") else ""}')
