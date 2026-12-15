#!/usr/bin/env python3
"""How soon after a block's timestamp each CKB RPC sees it: run on the server, it polls
get_tip_header every 0.2 s for SECONDS (default 120) on the public nodes and on Araknet's cache.

  python3 scripts/timing/block-arrival.py [seconds]
"""
import json, sys, threading, time, urllib.request

SECONDS = int(sys.argv[1]) if len(sys.argv) > 1 else 120
UPS = {"testnet.ckb.dev": "https://testnet.ckb.dev/", "testnet.ckbapp.dev": "https://testnet.ckbapp.dev/",
       "cache (127.0.0.1:8124)": "http://127.0.0.1:8124/"}
BODY = json.dumps({"id": 1, "jsonrpc": "2.0", "method": "get_tip_header", "params": []}).encode()
seen = {k: {} for k in UPS}


def poll(name, url):
    end = time.time() + SECONDS
    while time.time() < end:
        try:
            req = urllib.request.Request(url, BODY, {"content-type": "application/json", "user-agent": "curl/8"})
            h = json.load(urllib.request.urlopen(req, timeout=5))["result"]
            n = int(h["number"], 16)
            if n not in seen[name]:
                seen[name][n] = (time.time(), int(h["timestamp"], 16) / 1000)
        except Exception:
            pass
        time.sleep(0.2)


threads = [threading.Thread(target=poll, args=kv) for kv in UPS.items()]
[t.start() for t in threads]
[t.join() for t in threads]
blocks = sorted(set.intersection(*[set(v) for v in seen.values()]))[1:]  # the first was already there
print("seconds from a block's timestamp until each RPC answered with it")
print("block     " + "  ".join(f"{k:>22s}" for k in UPS))
for n in blocks:
    stamp = seen["testnet.ckb.dev"][n][1]
    print(f"{n}  " + "  ".join(f"{seen[k][n][0] - stamp:22.1f}" for k in UPS))
