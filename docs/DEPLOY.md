# Deploying Araknet to a VPS

This moves the running deployment from this Mac to one server, **without recreating
anything**. The same three Fiber nodes (keys, channels, balances), the same ledger, the same
model settings and the same books baseline continue on the VPS. Receipts, on-chain evidence
and "Books: Balanced" stay continuous.

Steps marked **[you]** are yours. Everything else is a command.

| Step | Where | What |
|---|---|---|
| 0 | **[you]** | Buy the VPS; optionally point a domain at it |
| 1 | Mac | Commit what you want to deploy |
| 2 | Mac | Cut-over pack: stop, pack, lock the local nodes |
| 3 | Mac | Copy two files to the VPS |
| 4 | VPS | `setup-vps.sh`: install, import, build, start, HTTPS |
| 5 | Mac | `verify-deploy.sh` |
| 6 | VPS, **[you]** decide | Make the paymaster public |
| 7 | **[you]** contact them | Outside reseller: send the kit, open their channel |
| 8 | VPS, **[you]** decide | Optional: a public channel to a hub |
| 9 | Mac | Record the link in `evidence/links.json` |

The demo is offline from step 2 until step 4 finishes. That's about 10–15 minutes, mostly
the frontend build.

## 0. The server [you]

- **Ubuntu 24.04 LTS** (22.04 also works), x86_64 or arm64, a public IPv4, root SSH.
- **Recommended: 2 vCPU, 4 GB RAM, 40 GB SSD.** 2 GB of RAM also works: the setup adds a
  2 GB swap file, because building the frontend needs about 1.5 GB. Three fnn nodes and the
  app are light at runtime; the node stores are under 100 MB today.
- **Provider firewall** (security group, cloud firewall): allow inbound TCP **22, 80, 443,
  8228**, and nothing else. The setup also turns on `ufw` with the same rules.
  - Oracle Cloud's Ubuntu images also ship their own iptables rules. Open the ports there too.
  - AWS EC2: the rules go in the instance's security group (inbound rules). Log in as
    `ubuntu` with the key pair's `.pem` file instead of `root`, copy files to `/home/ubuntu/`, and
    run the VPS scripts with `sudo bash`. Attach an Elastic IP before step 4: without one the
    public IP changes whenever the instance is stopped and started, which breaks the
    `sslip.io` link and the paymaster's announced address.
- **Domain (optional):** an A record pointing to the server's IP. Without one the site is
  `https://<ip-with-dashes>.sslip.io`, for example `https://203-0-113-7.sslip.io`. HTTPS is
  required either way: the in-browser receipt check uses WebCrypto, which browsers only
  allow on secure pages.

## 1. Commit (Mac)

The code bundle is **the committed HEAD**; uncommitted changes are not deployed. Commit,
then run the checks:

```bash
cd ~/projects/Araknet && git status --short && npm run check
```

**Run the full check suite and any evidence runs that need the nodes now** (`npm run check`,
`npm run check:fresh`, `scripts/…`). After the cut-over the nodes are no longer on this Mac.
From then on, check the deployment with `verify-deploy.sh`.

- Don't tunnel the VPS node ports back to the Mac to run the slow checks. Some of them
  start and kill a local backend, and a second backend with a different ledger paying from
  the same nodes would break the books.

## 2. Cut-over pack (Mac)

```bash
bash infra/deploy/pack-for-vps.sh --stop
```

You type `MIGRATE` to confirm. The script then:

1. Waits for in-flight answers to settle.
2. Stops the backend.
3. Waits until no payment is in flight on any node (#1791).
4. Stops the three nodes cleanly (SIGINT).
5. Packs into `~/araknet-migration/` (mode 600):
   - `araknet-state-<stamp>.tar.gz` and its `.sha256`: node keys and channel stores, the
     key password, the ledger (one consistent SQLite copy), `llm.local.json`,
     `backend/.env`, `infra/channel-baseline.json`, `infra/peers.json`, and a manifest with
     a sha256 for every file.
   - `araknet-code-<commit>.tar.gz`: `git archive` of HEAD.
6. Moves the local node folders to `~/.araknet-nodes/MIGRATED-<stamp>/`, so they can't be
   started here by accident.

> **The same node keys must never run in two places.** Two copies of a node sign different
> channel states, and the channels can be lost. After this step, the nodes live on the VPS.

To look at what would be packed without stopping anything, run it without `--stop`. That
pack is named `…-INSPECT-NOT-DEPLOYABLE` and `setup-vps.sh` refuses it.

## 3. Copy (Mac)

Use the exact file names the script printed:

```bash
scp ~/araknet-migration/araknet-state-<stamp>.tar.gz ~/araknet-migration/araknet-state-<stamp>.tar.gz.sha256 \
    ~/araknet-migration/araknet-code-<commit>.tar.gz root@<server-ip>:/root/
```

## 4. Set up (VPS)

```bash
ssh root@<server-ip>
cd /root && tar -xzf araknet-code-<commit>.tar.gz
bash araknet/infra/deploy/setup-vps.sh --state /root/araknet-state-<stamp>.tar.gz
#   add --domain demo.yourdomain.tld (and --email you@yourdomain.tld) if you set up DNS
```

What it does:

- **Installs pinned software, checking each download's checksum:** Node v24.24.0, fnn
  v0.10.1 (whose sha256 values are in `infra/deploy/lib.sh`), and Caddy from its official
  apt repository.
- **Sets up the `araknet` user and copies the app** to `/opt/araknet/app`.
- **Imports the state** after checking the manifest and every file's sha256.
- **Runs `npm ci` and builds the frontend.**
- **Starts five systemd services:**
  - `fnn-paymaster`, `fnn-service`, `fnn-reseller`;
  - `araknet-backend` on 127.0.0.1:3001;
  - `araknet-frontend` on 127.0.0.1:3000.
- **Puts Caddy (HTTPS) in front.**
- **Firewall:** opens SSH, 80, 443 and 8228. Node RPC ports stay on 127.0.0.1.

Re-running it is safe. If you lose the SSH session, run it again.

Where things live on the VPS:

| What | Path | Owner, mode |
|---|---|---|
| App | `/opt/araknet/app` | araknet |
| Node data (keys, channel stores, logs) | `/opt/araknet/{paymaster,service,reseller}` | araknet, 700 |
| Ledger and model settings | `/var/lib/araknet/araknet.db`, `llm.local.json` | araknet, 600 |
| Key password, backend env | `/etc/araknet/key-password`, `backend.env` | root, 600 |
| Site name, server IP | `/etc/araknet/domain`, `server-ip` | root |

## 5. Verify (Mac or VPS)

```bash
bash infra/deploy/verify-deploy.sh https://<domain>          # read-only, costs nothing
bash infra/deploy/verify-deploy.sh https://<domain> --paid   # plus one real starter answer, receipt checked
```

**PASS on everything** means:

- The certificate is valid.
- The pages load.
- All three nodes are online.
- The books are balanced.
- With `--paid`: an answer settled over Fiber, and its receipt verifies.

Then open the site on your phone.

## 6. Make the paymaster public (VPS) [you decide]

```bash
bash /opt/araknet/app/infra/deploy/make-paymaster-public.sh
```

What changes:

- The paymaster listens on 0.0.0.0:8228 and announces the server's IP, so outside Fiber
  nodes can connect to it.
- Its channels with the service and reseller nodes stay private.
- It is restarted only once no payment is in flight; the backend pauses for those seconds.

It prints the paymaster's full address (`/ip4/<ip>/tcp/8228/p2p/Qm…`). The outside reseller
needs it. It also writes that address to `PUBLIC_NODE_ADDRESS` in `/etc/araknet/backend.env`,
so the "pay from your own wallet" screen shows it. Both settings survive later `setup-vps.sh`
runs.

After the cut-over the slow product checks (`npm run check`, `check:submit`) can't reach nodes
from the Mac, so they show as pending, and `02-latency` fails because it can't connect. Don't run
them on the VPS either: check 03 starts a second backend on the live ledger and kills it
mid-payment. Their last full run before the cut-over is in `evidence/fresh-clone.md`; the live
deployment is checked with `verify-deploy.sh --paid`.

## 7. Outside reseller [you contact them]

1. **Send them `infra/reseller-kit/`:** `reseller-node.sh` and its plain-language `README.md`,
   plus the paymaster address from step 6.
2. **They run `setup` and `start`, and claim about 110 free testnet CKB.**
   - **They do need testnet CKB:** fnn v0.10.1 makes the accepting side fund its part of a
     channel (100 CKB by default, `auto_accept_channel_ckb_funding_amount`). A channel
     opened to a node with no CKB is dropped.
   - `start` prints their CKB testnet address. They claim free testnet CKB by hand at the
     Nervos faucet (https://faucet.nervos.org).
   - `status` shows the on-chain balance and says READY at 110 CKB or more.
   - Then they send back their node public key.
3. **Open their channel** (we fund it):

   ```bash
   bash /opt/araknet/app/infra/deploy/make-paymaster-public.sh open-channel --pubkey <their-pubkey> --ckb 200 --private
   ```

   - Open it only after their `status` says READY. Their node adds its 100 CKB when it accepts.
4. **Register them as a reseller** in the backend's reseller configuration. See
   `docs/SPEC.md`, "Ways into CKB".

## 8. Public channel to a hub (VPS) [you decide, optional]

This lets wallets on the public Fiber network reach Araknet through the network, not only
through a direct channel. It is visible on chain and in the network graph, and you type
`OPEN` to confirm:

```bash
bash /opt/araknet/app/infra/deploy/make-paymaster-public.sh open-channel \
  --pubkey <hub-pubkey> --address /ip4/<hub-ip>/tcp/8228/p2p/<hub-peer-id> --ckb 500
```

## 9. Evidence (Mac)

Record the link, then check:

```bash
echo '{ "demo_url": "https://<domain>" }' > evidence/links.json   # keep any other keys already there
npm run check:submit
```

## Updating the code later

On the Mac, commit, then bundle HEAD and copy it to the VPS:

```bash
git archive --format=tar.gz --prefix=araknet/ -o ~/araknet-migration/araknet-code-$(git rev-parse --short HEAD).tar.gz HEAD
scp ~/araknet-migration/araknet-code-<commit>.tar.gz root@<server-ip>:/root/
```

On the VPS:

```bash
cd /root && rm -rf araknet && tar -xzf araknet-code-<commit>.tar.gz
bash araknet/infra/deploy/setup-vps.sh   # no --state: the imported state is kept
```

The app is rebuilt and restarted. A node is restarted only if its config changed, and only
once no payment is in flight.

## Rollback

**Before the VPS nodes ever started** (setup failed early, or you stopped at step 3): stop
anything Araknet on the VPS (`systemctl disable --now fnn-paymaster fnn-service fnn-reseller
araknet-backend araknet-frontend`), then on the Mac:

```bash
bash infra/deploy/rollback-local.sh ~/.araknet-nodes/MIGRATED-<stamp>
(cd backend && npm start)
```

**After the VPS nodes have run, do not roll back to the Mac copy.** The VPS now holds the
newer channel state. Fix forward on the VPS instead. `setup-vps.sh` is safe to re-run, and
`journalctl -u <service>` plus `/opt/araknet/<node>/fnn.log` show what's wrong.

## Operations

- **Status:**
  - `systemctl status 'fnn-*' araknet-backend araknet-frontend caddy`
  - `curl -s 127.0.0.1:3001/api/status`
- **Logs:**
  - `journalctl -u araknet-backend -f`
  - `/opt/araknet/<node>/fnn.log` (rotated weekly)
- **Restarting a node:** first stop the backend and check that nothing is in flight (#1791).
  `make-paymaster-public.sh` and `setup-vps.sh` do this for you.
- **Backups:**
  - A backup is a cold copy of `/opt/araknet/<node>` taken while that node is stopped,
    plus `sqlite3 /var/lib/araknet/araknet.db ".backup …"`.
  - Never use `fnn --restore` (#1729).
- **Security:**
  - Node RPC (8227/8237/8247) listens on 127.0.0.1 only.
  - The backend listens on 127.0.0.1:3001 only (`HOST`, default 127.0.0.1). Keep 3001
    closed at the provider anyway.
  - Secrets live in `/etc/araknet` (root only) and `/var/lib/araknet` (araknet only).
