import { useEffect } from "react";
import { create } from "zustand";

/* What an answer costs in money, for the packs and the model picker. One
   constant; every price shown anywhere is derived from it. */
export const ANSWER_PRICE = { IDR: 90, INR: 0.45 } as const; // 1 answer = Rp90 = ₹0.45

export type Currency = keyof typeof ANSWER_PRICE;
export const CURRENCIES: ReadonlyArray<{ code: Currency; symbol: string; name: string }> = [
  { code: "IDR", symbol: "Rp", name: "Indonesian rupiah" },
  { code: "INR", symbol: "₹", name: "Indian rupee" },
];

const LOCALE: Record<Currency, string> = { IDR: "id-ID", INR: "en-IN" };
const CURRENCY_KEY = "araknetCurrency";

/* Friendly amounts: rupiah to the nearest 10 (100 from Rp10.000 up), rupees
   to the paisa below ₹100 and to the whole rupee above. */
function friendly(code: Currency, v: number): number {
  if (code === "IDR") return v < 10_000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100;
  return v < 100 ? Math.round(v * 100) / 100 : Math.round(v);
}

/* "Rp4.500", "₹22.50", "₹45" — the locale's own digits and separators, with
   the symbol set tight against the number. */
export function formatMoney(code: Currency, amount: number): string {
  const v = friendly(code, amount);
  const fraction = code === "INR" && !Number.isInteger(v) ? 2 : 0;
  return new Intl.NumberFormat(LOCALE[code], {
    style: "currency",
    currency: code,
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  })
    .formatToParts(v)
    .filter((p) => p.type !== "literal")
    .map((p) => p.value)
    .join("");
}

export const priceOfAnswers = (code: Currency, answers: number) => formatMoney(code, answers * ANSWER_PRICE[code]);

/* For visitors who think in dollars (judges, investors abroad): roughly what the rupiah price
   comes to, at the rate the business case uses (Rp18,387 per US$, JISDOR, 10 Dec 2026). Only a
   hint beside the real price, which is set in rupiah. Small amounts keep a third decimal, so one
   answer reads US$0.005 rather than US$0.00. */
const IDR_PER_USD = 18_387;
export function usdOfAnswers(answers: number): string {
  const v = (answers * ANSWER_PRICE.IDR) / IDR_PER_USD;
  const n = v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: v < 0.1 ? 3 : 2 });
  return "US$" + n;
}

/* The chosen currency is shared by every price on screen and remembered.
   The server render and the first client paint use the default (rupiah);
   a remembered choice is applied right after. */
interface CurrencyState {
  code: Currency;
  setCode: (code: Currency) => void;
}

export const useCurrencyStore = create<CurrencyState>((set) => ({
  code: "IDR",
  setCode: (code) => {
    set({ code });
    try {
      localStorage.setItem(CURRENCY_KEY, code);
    } catch {
      /* storage blocked: the choice lasts this visit */
    }
  },
}));

let restored = false;

export function useCurrency(): Currency {
  const code = useCurrencyStore((s) => s.code);
  useEffect(() => {
    if (restored) return;
    restored = true;
    try {
      const saved = localStorage.getItem(CURRENCY_KEY);
      if (saved && saved in ANSWER_PRICE) useCurrencyStore.setState({ code: saved as Currency });
    } catch {
      /* nothing remembered */
    }
  }, []);
  return code;
}
