import type { Fiber } from "@nervosnetwork/fiber-js";
import { hexToBytes, type WalletKeys } from "@/features/wallet/keys";

/* The Fiber node that runs inside this page. fiber-js ships as one ES module with its
   WASM inside (~16 MB); the /vendor/fiber-js route serves it from the installed package,
   and it is loaded only when someone opens /wallet — never part of the app's bundles. */

export const FIBER_JS_VERSION = "0.10.1"; // the same fnn version as Araknet's own nodes
const FIBER_JS_URL = `/vendor/fiber-js?v=${FIBER_JS_VERSION}`;
export const CKB_RPC_URL = "https://testnet.ckbapp.dev/";

type FiberModule = typeof import("@nervosnetwork/fiber-js");
export type FiberNode = Fiber;
export type LockScript = Awaited<ReturnType<Fiber["nodeInfo"]>>["default_funding_lock_script"];

export interface WalletNode {
  fiber: Fiber;
  pubkey: string;
  /** the lock the node's own CKB funds sit under: channel funding comes from it, closing returns to it */
  lock: LockScript;
}

let modulePromise: Promise<FiberModule> | null = null;
/* Warm the browser's cache from another page (on hover or touch of the link to /wallet),
   without running the module there: the file is immutable, so /wallet then loads it from cache. */
let prefetched = false;
export function prefetchFiberJs(): void {
  if (prefetched || typeof fetch === "undefined") return;
  prefetched = true;
  fetch(FIBER_JS_URL, { credentials: "same-origin" }).catch(() => (prefetched = false));
}

/* Called as early as possible on /wallet so the 16 MB download overlaps everything else. */
export function loadFiberJs(): Promise<FiberModule> {
  // A plain runtime import of a static file: neither bundler may follow it.
  modulePromise ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ FIBER_JS_URL) as Promise<FiberModule>;
  modulePromise.catch(() => (modulePromise = null));
  return modulePromise;
}

/* Testnet settings as fiber-js ships them, with three changes:
   - Araknet's secure WebSocket address is the only bootnode: a browser can only dial WebSocket
     addresses, this wallet only ever talks to Araknet, and dialing it during startup saves the
     seconds of connecting afterwards;
   - the chain is read through Araknet's cache when the site runs one: Fiber downloads the 2.3 MB
     genesis block on every channel funding, and the cache answers it from memory;
   - the chain is checked every second (default 4 s), so a channel is ready sooner after its blocks. */
function walletConfig(fiber: Fiber, araknetWss: string, ckbRpcUrl: string): string {
  const bootnodes = araknetWss ? `bootnode_addrs:\n    - "${araknetWss}"\n` : "bootnode_addrs: []\n";
  return fiber
    .getDefaultConfig("testnet", ckbRpcUrl)
    .replace(/bootnode_addrs:\n(\s+- .*\n)+/, bootnodes)
    .replace(/announce_listening_addr: true/, "announce_listening_addr: false")
    .replace(/^([ \t]*)rpc_url: (.*)$/m, "$1rpc_url: $2\n$1tx_tracing_polling_interval_ms: 1000");
}

/* The node logs to the browser console at "info"; a diagnostic run can ask for more detail
   (localStorage "araknet.fiberLog" = "debug" or "trace") to time each step of a channel opening. */
function logLevel(): "info" | "debug" | "trace" {
  try {
    const v = localStorage.getItem("araknet.fiberLog");
    return v === "debug" || v === "trace" ? v : "info";
  } catch {
    return "info";
  }
}

/* One node per page: React may mount twice, but a second start on the same
   IndexedDB store would fight the first. */
let nodePromise: Promise<WalletNode> | null = null;
export function startNode(keys: WalletKeys, araknetWss = "", ckbRpcUrl: string | null = null): Promise<WalletNode> {
  nodePromise ??= (async () => {
    const { Fiber } = await loadFiberJs();
    const fiber = new Fiber();
    await fiber.start(
      walletConfig(fiber, araknetWss, ckbRpcUrl || CKB_RPC_URL),
      hexToBytes(keys.fiberKey),
      hexToBytes(keys.ckbKey),
      undefined,
      logLevel(),
      "/araknet-wallet",
    );
    const info = await fiber.nodeInfo();
    return { fiber, pubkey: info.pubkey, lock: info.default_funding_lock_script };
  })();
  nodePromise.catch(() => (nodePromise = null));
  return nodePromise;
}

/* ---------- amounts: u64/u128 travel as hex strings in Fiber's API ---------- */

export const SHANNONS_PER_CKB = 100_000_000n;
/** one answer costs 0.1 CKB */
export const PRICE_SHANNONS = 10_000_000n;

export const hex = (n: bigint | number): `0x${string}` => `0x${BigInt(n).toString(16)}`;
export const fromHex = (h: string | undefined | null): bigint => {
  try {
    return h ? BigInt(h) : 0n;
  } catch {
    return 0n;
  }
};

const CONFIRMING = "Confirming on CKB testnet — usually about a minute";

/* Fiber's channel states, in words a person can follow. Flags come as names joined by "|"
   (fiber-json-types define_rpc_flags). Once both sides have sent their signatures the funding
   transaction is complete and sent to CKB; the node stays in AwaitingTxSignatures until it is
   confirmed, so that is the wait for CKB, not for signing. */
export function channelStep(stateName: string, stateFlags = ""): string {
  switch (stateName) {
    case "NegotiatingFunding":
      return "Agreeing on the channel with Araknet's node";
    case "AwaitingTxSignatures": {
      const flags = stateFlags.split("|").map((f) => f.trim());
      const signed =
        flags.includes("TX_SIGNATURES_SENT") ||
        (flags.includes("OUR_TX_SIGNATURES_SENT") && flags.includes("THEIR_TX_SIGNATURES_SENT"));
      return signed ? CONFIRMING : "Signing the funding transaction";
    }
    case "CollaboratingFundingTx":
    case "SigningCommitment":
      return "Signing the funding transaction";
    case "AwaitingChannelReady":
      return CONFIRMING;
    case "ChannelReady":
      return "Ready";
    case "ShuttingDown":
      return "Closing — the CKB goes back to this wallet's address";
    case "Closed":
      return "Closed";
    default:
      return stateName;
  }
}

export const OPENING_STATES = new Set([
  "NegotiatingFunding",
  "CollaboratingFundingTx",
  "SigningCommitment",
  "AwaitingTxSignatures",
  "AwaitingChannelReady",
]);
