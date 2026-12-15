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
function loadFiberJs(): Promise<FiberModule> {
  // A plain runtime import of a static file: neither bundler may follow it.
  modulePromise ??= import(/* webpackIgnore: true */ /* turbopackIgnore: true */ FIBER_JS_URL) as Promise<FiberModule>;
  modulePromise.catch(() => (modulePromise = null));
  return modulePromise;
}

/* Testnet settings as fiber-js ships them, minus the public TCP bootnodes (a browser
   can only dial WebSocket addresses, and this wallet only ever talks to Araknet). */
function walletConfig(fiber: Fiber): string {
  return fiber
    .getDefaultConfig("testnet", CKB_RPC_URL)
    .replace(/bootnode_addrs:\n(\s+- .*\n)+/, "bootnode_addrs: []\n")
    .replace(/announce_listening_addr: true/, "announce_listening_addr: false");
}

/* One node per page: React may mount twice, but a second start on the same
   IndexedDB store would fight the first. */
let nodePromise: Promise<WalletNode> | null = null;
export function startNode(keys: WalletKeys): Promise<WalletNode> {
  nodePromise ??= (async () => {
    const { Fiber } = await loadFiberJs();
    const fiber = new Fiber();
    await fiber.start(
      walletConfig(fiber),
      hexToBytes(keys.fiberKey),
      hexToBytes(keys.ckbKey),
      undefined,
      "info",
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

/* Fiber's channel states, in words a person can follow */
export function channelStep(stateName: string): string {
  switch (stateName) {
    case "NegotiatingFunding":
      return "Agreeing on the channel with Araknet's node";
    case "CollaboratingFundingTx":
    case "SigningCommitment":
    case "AwaitingTxSignatures":
      return "Signing the funding transaction";
    case "AwaitingChannelReady":
      return "Confirming on CKB testnet — usually 1–3 minutes";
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
