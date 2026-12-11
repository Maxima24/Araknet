"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashOut, setAnswersLeft } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";
import { errorClass } from "@/lib/data/araknet/client";

/* Screen 08 — refund of unused answers, wired to POST /api/cashout. Counts
   answers, never currency; the exact figures live in the proof area. */
export function RefundModal({ answersLeft, onClose }: { answersLeft: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [result, setResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const none = !answersLeft;

  async function confirm() {
    const n = answersLeft ?? 0;
    setPending(true);
    try {
      const userId = getUserId();
      await cashOut(userId);
      setAnswersLeft(qc, userId, 0);
      qc.invalidateQueries({ queryKey: ["activity"] });
      setResult(
        `Done — your ${n} unused answer${n === 1 ? "" : "s"} were returned. ` +
          "The exact figures are in the proof area.",
      );
    } catch (e) {
      setResult(
        errorClass(e) === "refusal"
          ? "You have no unused answers to return."
          : "Couldn't cash out right now — try again.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="modalback"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label="Refund">
        <div className="tiny">REFUND</div>
        <h2>Unused answers.</h2>
        {result ? (
          <p>{result}</p>
        ) : none ? (
          <p>You have no unused answers to return.</p>
        ) : (
          <p>
            Return your {answersLeft} unused answer{answersLeft === 1 ? "" : "s"}? Eligible unused value
            is returned over the payment channel.
          </p>
        )}
        {!result && !none && (
          <button type="button" className="btn" disabled={pending} onClick={confirm}>
            Return answers ↗
          </button>
        )}
        <button type="button" className="btn outline" onClick={onClose}>
          {result || none ? "Close" : "Cancel"}
        </button>
      </div>
    </div>
  );
}
