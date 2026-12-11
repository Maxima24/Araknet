"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { setAnswersLeft, topUp } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";
import { useAppStore } from "@/stores/app-store";

const PACKS = [
  [25, "A little curiosity"],
  [100, "Room to explore"],
  [500, "More room to think"],
] as const;

/* The three answer packs (screens 05/06). The fiat payment is simulated for
   the demo; the answers are added for real through POST /api/topup. */
export function PackCards() {
  const [checkout, setCheckout] = useState<number | null>(null);
  return (
    <>
      <div className="monoliths">
        {PACKS.map(([n, blurb], i) => (
          <article
            className={i === 1 ? "monolith featured rev" : "monolith rev"}
            style={{ "--rd": `${i * 110}ms` } as React.CSSProperties}
            key={n}
          >
            <span className="tiny">PREPAID ANSWERS</span>
            <div className="qty">{n}</div>
            <div>answers</div>
            <p>{blurb}. Same experience, no monthly plan.</p>
            <button type="button" className="btn outline" onClick={() => setCheckout(n)}>
              Choose pack ↗
            </button>
          </article>
        ))}
      </div>
      {checkout !== null && <CheckoutModal answers={checkout} onClose={() => setCheckout(null)} />}
    </>
  );
}

function CheckoutModal({ answers, onClose }: { answers: number; onClose: () => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    try {
      const userId = getUserId();
      const r = await topUp(userId, answers);
      setAnswersLeft(qc, userId, r.answersLeft);
      qc.invalidateQueries({ queryKey: ["activity"] });
      showToast(answers + " answers added");
      onClose();
      router.push("/chat");
    } catch {
      showToast("Top-up failed — try again");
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
      <div className="modal" role="dialog" aria-modal="true" aria-label="Checkout">
        <div className="tiny">SIMULATED TOP-UP</div>
        <h2>{answers} more answers.</h2>
        <p>
          No card details are collected — demo: fiat payment simulated. The answers are added to your
          balance for real.
        </p>
        <button type="button" className="btn" disabled={pending} onClick={confirm}>
          Add {answers} answers ↗
        </button>
        <button type="button" className="btn outline" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
