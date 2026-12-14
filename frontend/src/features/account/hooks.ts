import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type {
  BalanceResponse,
  CashoutResponse,
  ReceiptRow,
  ReceiptsResponse,
  TopupResponse,
  WelcomeResponse,
} from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";

export const balanceKey = (userId: string) => ["balance", userId] as const;

export const fetchBalance = (userId: string) =>
  araknet<BalanceResponse>("/api/balance/" + encodeURIComponent(userId));

/* Warm the balance fetch immediately so the pill fills right after first paint. */
export function useBalance(userId: string) {
  return useQuery({
    queryKey: balanceKey(userId),
    queryFn: () => fetchBalance(userId),
    enabled: Boolean(userId),
  });
}

/* Flows that already know the new balance (every answer carries it) push it
   straight into the cache — the pill updates without another request. */
export function setAnswersLeft(qc: QueryClient, userId: string, answersLeft: number): void {
  qc.setQueryData<BalanceResponse>(balanceKey(userId), { answersLeft });
}

export function getAnswersLeft(qc: QueryClient, userId: string): number | null {
  return qc.getQueryData<BalanceResponse>(balanceKey(userId))?.answersLeft ?? null;
}

export const topUp = (userId: string, answers: number) =>
  araknet<TopupResponse>("/api/topup", { body: { userId, answers } });

export const cashOut = (userId: string) =>
  araknet<CashoutResponse>("/api/cashout", { body: { userId } });

/* ---------- starter answers ----------
   A new visitor's first answers are on the house. The server decides who is
   new; the browser asks once per user id and remembers that it did. A refusal
   (today's starter answers are gone) or a failure stays silent and is asked
   again on a later visit. */

const WELCOME_KEY = "araknetWelcomed";
let welcomeAsked = ""; // the user id already asked during this page load

export function useStarterAnswers(userId: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId || welcomeAsked === userId) return;
    welcomeAsked = userId;
    try {
      if (localStorage.getItem(WELCOME_KEY) === userId) return;
    } catch {
      /* storage blocked: the server's own once-per-user rule still holds */
    }
    araknet<WelcomeResponse>("/api/welcome", { body: { userId } })
      .then((r) => {
        try {
          localStorage.setItem(WELCOME_KEY, userId);
        } catch {
          /* asked again next visit; the server answers granted 0 */
        }
        if (!(r.granted > 0)) return;
        setAnswersLeft(qc, userId, r.answersLeft);
        // a balance read that raced the grant must not win
        qc.invalidateQueries({ queryKey: balanceKey(userId) });
        qc.invalidateQueries({ queryKey: ["activity"] });
        qc.invalidateQueries({ queryKey: ["receipts"] });
        qc.invalidateQueries({ queryKey: ["proof"] });
        useAppStore.getState().showToast(`${r.granted} answers on us — ask anything.`);
      })
      .catch(() => {});
  }, [userId, qc]);
}

/* Starter answers are spent first and never refunded — the same rule the
   server applies, read from the same ledger rows. */
export function starterLeft(rows: ReceiptRow[]): number {
  const grant = rows.find((r) => r.welcome || (r.role === "topup" && Number(r.message_n) === 0));
  if (!grant) return 0;
  if (rows.some((r) => r.role === "refund" && r.status === "SETTLED")) return 0;
  const spent = rows
    .filter((r) => r.role === "answer" && r.status === "SETTLED")
    .reduce((sum, r) => sum + (Number.isInteger(r.answers) && r.answers > 0 ? r.answers : 1), 0);
  const granted = Number.isInteger(grant.answers) && grant.answers > 0 ? grant.answers : 0;
  return Math.max(0, granted - spent);
}

/* ---------- activity (screen 07) ----------
   Real ledger rows, translated into answer counts — never a monetary price
   per answer in this list. Pack and refund sizes are derived by dividing the
   row's value by the user's own per-answer charge; when that isn't derivable
   the row stays wordy rather than inventing a number. */

export interface ActivityRow {
  event: string;
  detail: string;
  change: string;
}

export const activityKey = (userId: string) => ["activity", userId] as const;

const when = (ms: number) =>
  ms
    ? new Date(ms).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

export async function fetchActivity(userId: string): Promise<ActivityRow[]> {
  const { receipts } = await araknet<ReceiptsResponse>(
    "/api/receipts?userId=" + encodeURIComponent(userId),
  );
  const rows = receipts.filter((r) => ["answer", "topup", "refund", "wallet_in", "wallet_out"].includes(r.role));
  rows.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  /* The server states how many answers each row stands for (models cost
     different numbers of answers), so nothing here is inferred from amounts. */
  const plural = (n: number) => `${n} answer${n === 1 ? "" : "s"}`;

  return rows.map((r) => {
    const n = Number.isInteger(r.answers) && r.answers > 0 ? r.answers : null;
    if (r.role === "topup" && (r.welcome || Number(r.message_n) === 0))
      return { event: "Starter answers", detail: when(r.created_at), change: n ? `+${plural(n)}` : "on us" };
    if (r.role === "topup")
      return { event: "Answer pack added", detail: when(r.created_at), change: n ? `+${plural(n)}` : "+pack" };
    if (r.role === "refund")
      return { event: "Refund issued", detail: when(r.created_at), change: n ? `−${plural(n)}` : "balance returned" };
    if (r.role === "wallet_in") {
      if (r.status === "SETTLED")
        return { event: "Paid from your wallet", detail: when(r.created_at), change: n ? `+${plural(n)}` : "+answers" };
      return {
        event: r.status === "PENDING" ? "Wallet invoice waiting" : "Wallet invoice expired",
        detail: when(r.created_at),
        change: "—",
      };
    }
    if (r.role === "wallet_out") {
      if (r.status === "SETTLED")
        return { event: "Sent to your wallet", detail: when(r.created_at), change: n ? `−${plural(n)}` : "sent" };
      return {
        event: r.status === "PENDING" ? "Sending to your wallet" : "Wallet payout didn't go through",
        detail: when(r.created_at),
        change: r.status === "PENDING" ? (n ? `−${plural(n)} set aside` : "set aside") : "answers back",
      };
    }
    return {
      event: r.status === "SETTLED" ? "Answer received" : "Answer " + String(r.status).toLowerCase(),
      detail: when(r.created_at),
      change: `−${plural(n ?? 1)}`,
    };
  });
}

export function useActivity(userId: string) {
  return useQuery({
    queryKey: activityKey(userId),
    queryFn: () => fetchActivity(userId),
    enabled: Boolean(userId),
    staleTime: 0,
  });
}
