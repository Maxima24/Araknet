"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashOut, setAnswersLeft, starterLeft } from "@/features/account/hooks";
import { answersText } from "@/features/chat/models";
import { getUserId } from "@/features/chat/session";
import { useReceipts } from "@/features/proof/hooks";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";

const STARTER_KEPT = "Starter answers are on us, so they can't be returned — they're yours to ask with.";

/* Screen 08 — refund of unused answers, wired to POST /api/cashout. Counts
   answers, never currency; the exact figures live in the proof area.
   Starter answers are spent first and are never paid out: the modal says how
   many of the balance are returnable, by the same rule the server applies. */
export function RefundModal({ answersLeft, onClose }: { answersLeft: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []); // the /refund route renders this on the server too
  const { data: rows } = useReceipts(userId, Boolean(answersLeft));
  const [result, setResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const left = answersLeft ?? 0;
  const starter = rows ? Math.min(left, starterLeft(rows)) : 0;
  const returnable = left - starter;
  const none = left === 0;
  const onlyStarter = !none && returnable === 0;

  async function confirm() {
    setPending(true);
    try {
      await cashOut(userId);
      setAnswersLeft(qc, userId, 0);
      for (const key of ["activity", "receipts", "proof"]) qc.invalidateQueries({ queryKey: [key] });
      setResult(
        `Done — your ${answersText(returnable)} ${returnable === 1 ? "was" : "were"} returned. ` +
          "The exact figures are in the proof area.",
      );
    } catch (e) {
      setResult(
        errorClass(e) !== "refusal"
          ? "Couldn't cash out right now — try again."
          : /starter/i.test(errorMessage(e))
            ? STARTER_KEPT
            : "You have no unused answers to return.",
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
        ) : onlyStarter ? (
          <p>
            Your {answersText(starter)} {starter === 1 ? "is a starter answer" : "are starter answers"} — on us,
            so there&rsquo;s nothing to return. {starter === 1 ? "It’s" : "They’re"} yours to ask with.
          </p>
        ) : (
          <p>
            Return your {returnable} unused answer{returnable === 1 ? "" : "s"}? What they&rsquo;re worth goes
            back to you.
            {starter > 0 &&
              ` Your ${answersText(starter)} on us ${starter === 1 ? "isn't" : "aren't"} refundable and ${
                starter === 1 ? "ends" : "end"
              } with the refund.`}
          </p>
        )}
        {!result && !none && !onlyStarter && (
          <button type="button" className="btn" disabled={pending} onClick={confirm}>
            Return answers ↗
          </button>
        )}
        <button type="button" className="btn outline" onClick={onClose}>
          {result || none || onlyStarter ? "Close" : "Cancel"}
        </button>
      </div>
    </div>
  );
}
