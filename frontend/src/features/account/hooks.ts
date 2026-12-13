import { useQuery, type QueryClient } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { BalanceResponse, CashoutResponse, ReceiptsResponse, TopupResponse } from "@/lib/data/types";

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
  const rows = receipts.filter((r) => ["answer", "topup", "refund"].includes(r.role));
  rows.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));

  /* The server states how many answers each row stands for (models cost
     different numbers of answers), so nothing here is inferred from amounts. */
  const plural = (n: number) => `${n} answer${n === 1 ? "" : "s"}`;

  return rows.map((r) => {
    const n = Number.isInteger(r.answers) && r.answers > 0 ? r.answers : null;
    if (r.role === "topup")
      return { event: "Answer pack added", detail: when(r.created_at), change: n ? `+${plural(n)}` : "+pack" };
    if (r.role === "refund")
      return { event: "Refund issued", detail: when(r.created_at), change: n ? `−${plural(n)}` : "balance returned" };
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
