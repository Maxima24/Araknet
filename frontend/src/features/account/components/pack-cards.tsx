"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { setAnswersLeft, topUp } from "@/features/account/hooks";
import { CURRENCIES, priceOfAnswers, usdOfAnswers, useCurrency, useCurrencyStore } from "@/features/account/currency";
import { getUserId } from "@/features/chat/session";
import { useAppStore } from "@/stores/app-store";

const PACKS = [
  [25, "A little curiosity"],
  [100, "Room to explore"],
  [500, "More room to think"],
] as const;

export const SIMULATED_LINE = "Testnet demo: top-ups are simulated — no real money.";

/* The three answer packs (screens 05/06), priced in the visitor's currency.
   The money side is simulated for the demo; the answers are added for real
   through POST /api/topup. */
export function PackCards() {
  const [checkout, setCheckout] = useState<number | null>(null);
  const code = useCurrency();
  return (
    <>
      <CurrencyToggle />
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
            <div className="packprice">
              <b>{priceOfAnswers(code, n)}</b>
              <span>once — no renewal</span>
            </div>
            <div className="usdhint">≈ {usdOfAnswers(n)}</div>
            <p>{blurb}. Same experience, no monthly plan.</p>
            <button type="button" className="btn outline" onClick={() => setCheckout(n)}>
              Choose pack ↗
            </button>
          </article>
        ))}
      </div>
      <p className="simline">{SIMULATED_LINE}</p>
      {checkout !== null && <CheckoutModal answers={checkout} onClose={() => setCheckout(null)} />}
    </>
  );
}

/* Rp / ₹ — remembered, shared with the model picker's "≈" prices. */
export function CurrencyToggle() {
  const code = useCurrency();
  const setCode = useCurrencyStore((s) => s.setCode);
  return (
    <div className="currencytoggle" role="radiogroup" aria-label="Show prices in">
      {CURRENCIES.map((c) => (
        <button
          key={c.code}
          type="button"
          role="radio"
          aria-checked={code === c.code}
          aria-label={c.name}
          title={c.name}
          className={code === c.code ? "on" : undefined}
          onClick={() => setCode(c.code)}
        >
          {c.symbol}
        </button>
      ))}
    </div>
  );
}

function CheckoutModal({ answers, onClose }: { answers: number; onClose: () => void }) {
  const qc = useQueryClient();
  const code = useCurrency();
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
        <p className="checkoutprice">
          <b>{priceOfAnswers(code, answers)}</b> <span className="usdhint">≈ {usdOfAnswers(answers)}</span> once,
          for {answers} answers.
        </p>
        <p>
          {SIMULATED_LINE} No card or account details are collected; the answers are added to your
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
