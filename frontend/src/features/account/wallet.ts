import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { WalletCashoutResponse, WalletInvoiceResponse, WalletInvoiceStatus } from "@/lib/data/types";

/* Ways into CKB — doors for people who already use Fiber. The everyday path
   (rupiah packs, "answers left") never needs any of this; here CKB amounts are
   shown on purpose, because the visitor is paying from their own wallet. */

export const SHANNONS_PER_CKB = 100_000_000n;

/* "1 CKB", "0.1 CKB", "12.5 CKB" — exact, from the server's shannon string. */
export function ckbText(shannons: string | number | bigint): string {
  let v: bigint;
  try {
    v = BigInt(shannons);
  } catch {
    return "—";
  }
  const whole = v / SHANNONS_PER_CKB;
  const frac = (v % SHANNONS_PER_CKB).toString().padStart(8, "0").replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}${frac ? "." + frac : ""} CKB`;
}

export const WALLET_CHOICES = [10, 100, 500] as const;
export const WALLET_POLL_MS = 1500;

export const requestWalletInvoice = (userId: string, answers: number) =>
  araknet<WalletInvoiceResponse>("/api/wallet/invoice", { body: { userId, answers } });

export const walletInvoiceKey = (paymentHash: string) => ["wallet-invoice", paymentHash] as const;

/* Asks every 1.5 s whether the invoice was paid, and stops once it was paid
   or expired. Polling also pauses while the tab is hidden. */
export function useWalletInvoiceStatus(userId: string, paymentHash: string | null) {
  return useQuery({
    queryKey: walletInvoiceKey(paymentHash ?? ""),
    queryFn: () =>
      araknet<WalletInvoiceStatus>(
        "/api/wallet/invoice/" + encodeURIComponent(paymentHash ?? "") + "?userId=" + encodeURIComponent(userId),
      ),
    enabled: Boolean(userId && paymentHash),
    refetchInterval: (q) => (q.state.data && q.state.data.status !== "waiting" ? false : WALLET_POLL_MS),
    refetchIntervalInBackground: false,
    staleTime: 0,
    retry: 2,
  });
}

export const cashOutToWallet = (userId: string, invoice: string) =>
  araknet<WalletCashoutResponse>("/api/cashout", { body: { userId, invoice } });

/* mm:ss until a moment, never negative */
export function countdown(untilMs: number, nowMs: number): string {
  const s = Math.max(0, Math.round((untilMs - nowMs) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const shortKey = (k: string) => (k.length > 18 ? `${k.slice(0, 8)}…${k.slice(-6)}` : k);

