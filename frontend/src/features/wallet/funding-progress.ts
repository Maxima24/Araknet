"use client";

/* What CKB testnet says about a channel's funding transaction while it confirms: whether a CKB
   node has it, the block it is in, and the chain's latest block. The wallet's opening panel turns
   this into checkpoints a person can see tick by, so a slow block never looks like a stuck page.
   Read through Araknet's CKB RPC cache (/ckb-rpc) when the site runs one, else the public node. */

import { useEffect, useState } from "react";
import { CKB_RPC_URL } from "@/features/wallet/node";

/** Fiber calls a channel ready this many blocks after its funding transaction's block
    (CKB_TX_TRACING_CONFIRMATIONS in fnn / fiber-js 0.10.1) */
export const FIBER_CONFIRMATIONS = 4;
const READ_EVERY_MS = 2_000;

export type FundingStatus = "unknown" | "pending" | "proposed" | "committed" | "rejected";

export interface FundingProgress {
  /** null until CKB has been asked */
  status: FundingStatus | null;
  /** why CKB rejected it, if it did */
  reason: string | null;
  /** the block the funding transaction is in */
  block: number | null;
  /** CKB's latest block and when it was made (ms) */
  tip: number | null;
  tipAt: number | null;
}

const NONE: FundingProgress = { status: null, reason: null, block: null, tip: null, tipAt: null };

async function rpc<T>(url: string, method: string, params: unknown[]): Promise<T> {
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
  });
  const j = (await r.json()) as { result?: T; error?: { message?: string } };
  if (j.error || !("result" in j)) throw new Error(j.error?.message ?? `CKB answered ${r.status}`);
  return j.result as T;
}

/** the funding transaction's hash: the first 32 bytes of the channel's outpoint */
export function fundingTxHash(outpoint: string | null | undefined): string | null {
  return outpoint && /^0x[0-9a-fA-F]{64}/.test(outpoint) ? outpoint.slice(0, 66) : null;
}

/** Read every 2 s while `txHash` is set. A failed read keeps the last answer: checkpoints only move forward. */
export function useFundingProgress(txHash: string | null, ckbRpcUrl: string | null): FundingProgress {
  const [p, setP] = useState<FundingProgress>(NONE);
  useEffect(() => {
    if (!txHash) return;
    setP(NONE); // another channel: start over
    const url = ckbRpcUrl || CKB_RPC_URL;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const read = async () => {
      try {
        const [tx, tip] = await Promise.all([
          // "0x1": the status only, not the whole transaction
          rpc<{ tx_status?: { status?: string; block_number?: string | null; reason?: string | null } }>(
            url,
            "get_transaction",
            [txHash, "0x1"],
          ),
          rpc<{ number: string; timestamp: string }>(url, "get_tip_header", []),
        ]);
        if (stop) return;
        const s = tx?.tx_status;
        const status = (["unknown", "pending", "proposed", "committed", "rejected"] as const).find((x) => x === s?.status) ?? "unknown";
        setP((prev) => {
          // a node that hasn't seen it yet (or a read from a node behind the others) never undoes progress
          const order: FundingStatus[] = ["unknown", "pending", "proposed", "committed"];
          const keepPrev = prev.status && status !== "rejected" && order.indexOf(prev.status) > order.indexOf(status);
          const tipNumber = Number(BigInt(tip.number));
          return {
            status: keepPrev ? prev.status : status,
            reason: status === "rejected" ? (s?.reason ?? null) : null,
            block: status === "committed" && s?.block_number ? Number(BigInt(s.block_number)) : prev.block,
            tip: Math.max(tipNumber, prev.tip ?? 0),
            tipAt: tipNumber >= (prev.tip ?? 0) ? Number(BigInt(tip.timestamp)) : prev.tipAt,
          };
        });
      } catch {
        // keep what was shown; the next read tries again
      } finally {
        if (!stop) timer = setTimeout(read, READ_EVERY_MS);
      }
    };
    read();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [txHash, ckbRpcUrl]);
  return txHash ? p : NONE;
}
