import { useQuery, type QueryClient } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { BalanceResponse, CashoutResponse, TopupResponse } from "@/lib/data/types";

export const balanceKey = (userId: string) => ["balance", userId] as const;

export const fetchBalance = (userId: string) =>
  araknet<BalanceResponse>("/api/balance/" + encodeURIComponent(userId));

/* Warm the balance fetch immediately so the counter fills right after first paint. */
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
