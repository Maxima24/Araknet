"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Fiber } from "@nervosnetwork/fiber-js";
import { fetchAraknetNode, type AraknetNode } from "@/features/wallet/araknet-node";
import { walletChain, type WalletChain } from "@/features/wallet/chain";
import type { WalletKeys } from "@/features/wallet/keys";
import { OPENING_STATES, loadFiberJs, startNode, type WalletNode } from "@/features/wallet/node";

/* the package only exports its root, so channel types come from its methods */
export type Channel = Awaited<ReturnType<Fiber["listChannels"]>>["channels"][number];

export type WalletPhase =
  | { kind: "loading"; step: string }
  | { kind: "error"; message: string }
  | { kind: "otherTab" }
  | { kind: "running" };

export interface WalletState {
  phase: WalletPhase;
  node: WalletNode | null;
  chain: WalletChain | null;
  araknet: AraknetNode | null;
  /** on-chain CKB at the wallet's address, shannons (null until first read) */
  onchain: bigint | null;
  /** the channel with Araknet that matters now: ready, opening or closing */
  channel: Channel | null;
  connected: boolean;
  /** the page's node has been out of touch with Araknet's node for a while: offer a restart */
  stalled: boolean;
  refresh: () => Promise<void>;
}

const POLL_MS = 10_000;
// while a channel opens or closes: show the change the moment the node has it
const FAST_POLL_MS = 1_000;
const CONNECT_POLL_MS = 1_000;
const CALL_LIMIT_MS = 8_000; // one node call that never returns must not stop the loop
const STALLED_AFTER_MS = 45_000;

function withLimit<T>(p: Promise<T>, ms = CALL_LIMIT_MS): Promise<T | null> {
  return Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/* Only one tab may run this wallet's node: two nodes on one IndexedDB store would
   sign different channel states. The Web Locks API holds the claim for the page's life,
   so it is claimed once per page — a remount (React runs effects twice in development)
   must not find its own page holding it. */
let lockClaim: Promise<boolean> | null = null;
function claimWalletLock(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("locks" in navigator)) return Promise.resolve(true);
  return (lockClaim ??= new Promise((resolve) => {
    navigator.locks
      .request("araknet-wallet-node", { ifAvailable: true }, (lock) => {
        resolve(Boolean(lock));
        return lock ? new Promise<void>(() => {}) : undefined; // held until the page goes away
      })
      .catch(() => resolve(true));
  }));
}

function pickChannel(channels: Channel[]): Channel | null {
  const live = channels.filter((c) => c.state.state_name !== "Closed");
  return (
    live.find((c) => c.state.state_name === "ChannelReady") ??
    live.find((c) => OPENING_STATES.has(c.state.state_name)) ??
    live[0] ??
    null
  );
}

export function useWallet(keys: WalletKeys): WalletState {
  const [phase, setPhase] = useState<WalletPhase>({ kind: "loading", step: "Checking this browser" });
  const [node, setNode] = useState<WalletNode | null>(null);
  const [chain, setChain] = useState<WalletChain | null>(null);
  const [araknet, setAraknet] = useState<AraknetNode | null>(null);
  const [onchain, setOnchain] = useState<bigint | null>(null);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [connected, setConnected] = useState(false);
  const [stalled, setStalled] = useState(false);
  const lastInTouch = useRef(Date.now());
  const live = useRef({ node, chain, araknet });
  live.current = { node, chain, araknet };

  /* start: claim the tab, load fiber-js, start the node, learn the address and Araknet's node */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!(await claimWalletLock())) return !cancelled && setPhase({ kind: "otherTab" });
      setPhase({ kind: "loading", step: "Loading the Fiber node (about 16 MB the first time)" });
      loadFiberJs().catch(() => {}); // the download starts now, alongside the rest
      const araknetNode = fetchAraknetNode();
      const [n, c, a] = await Promise.all([
        araknetNode.then((x) => startNode(keys, x.wssAddress, x.ckbRpcUrl)),
        walletChain(keys.ckbKey),
        araknetNode,
      ]);
      if (cancelled) return;
      n.fiber.connectPeer({ address: a.wssAddress }).catch(() => {}); // the poll below keeps it connected
      setNode(n);
      setChain(c);
      setAraknet(a);
      setPhase({ kind: "running" });
    })().catch((e: unknown) => {
      if (cancelled) return;
      console.debug("wallet start", e);
      setPhase({
        kind: "error",
        message:
          "The Fiber node couldn't start in this browser. Private windows and blocked site storage stop it — try a normal window.",
      });
    });
    return () => {
      cancelled = true;
    };
  }, [keys]);

  /* withBalance false: only the node's own state (no network call), for the quick checks */
  const refresh = useCallback(async (withBalance = true) => {
    const { node: n, chain: c, araknet: a } = live.current;
    if (!n || !c || !a) return;
    // the balance is a call to a public CKB node; the channel state doesn't wait for it
    const balance = withBalance
      ? withLimit(c.balance())
          .catch(() => null)
          .then((bal) => {
            if (bal !== null) setOnchain(bal);
          })
      : null;
    const [chans, peers] = await Promise.all([
      withLimit(n.fiber.listChannels({ pubkey: a.pubkey })).catch(() => null),
      withLimit(n.fiber.listPeers()).catch(() => null),
    ]);
    if (chans) setChannel(pickChannel(chans.channels ?? []));
    const isPeer = Boolean(
      (peers as { peers?: { pubkey: string }[] } | null)?.peers?.some((p) => p.pubkey.replace(/^0x/, "") === a.pubkey),
    );
    setConnected(isPeer);
    if (isPeer) lastInTouch.current = Date.now();
    setStalled(!isPeer && Date.now() - lastInTouch.current > STALLED_AFTER_MS);
    if (!isPeer) await withLimit(n.fiber.connectPeer({ address: a.wssAddress })).catch(() => {});
    await balance;
  }, []);

  /* keep reading: faster while connecting, or while a channel is opening or closing */
  const busy = !connected || (channel !== null && channel.state.state_name !== "ChannelReady");
  useEffect(() => {
    if (phase.kind !== "running") return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    let ticks = 0;
    const tick = async () => {
      // the balance every third check while a channel opens or closes, every check otherwise
      await refresh(!busy || ticks++ % 3 === 0).catch(() => {});
      if (!stop) timer = setTimeout(tick, !connected ? CONNECT_POLL_MS : busy ? FAST_POLL_MS : POLL_MS);
    };
    tick();
    /* browsers pause background tabs: catch up the moment this one is in front again */
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [phase.kind, refresh, busy, connected]);

  return { phase, node, chain, araknet, onchain, channel, connected, stalled, refresh };
}
