import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { AdminProvider, AdminRoster, AdminTestResponse, HealthResponse } from "@/lib/data/types";

/* Live node health — read from the backend, which asks the Fiber nodes. */
export const healthKey = ["health"] as const;

export function useHealth() {
  return useQuery({
    queryKey: healthKey,
    queryFn: () => araknet<HealthResponse>("/api/health"),
    staleTime: 0,
  });
}

/* Every operator request carries the admin token from sessionStorage. */
const tokenHeader = () => ({ "x-admin-token": sessionStorage.getItem("adminToken") || "" });

export const rosterKey = ["admin", "roster"] as const;

export const fetchRoster = () => araknet<AdminRoster>("/api/admin/llm", { headers: tokenHeader() });

export function useRoster(enabled: boolean) {
  return useQuery({ queryKey: rosterKey, queryFn: fetchRoster, enabled });
}

export interface ProviderDraft {
  name: string;
  label: string;
  provider: string;
  model: string;
  baseUrl: string;
  apiKey: string;
  enabled: boolean;
  price: number; // whole answers per reply, 1–20
  thinking: boolean; // OpenRouter reasoning on/off
  description: string; // ≤120 chars, shown to users
  maxAnswerTokens?: number; // omitted = keep the stored value / server default
}

export const saveProvider = (draft: ProviderDraft) =>
  araknet<AdminProvider>("/api/admin/llm", { body: draft, headers: tokenHeader() });

export const activateProvider = (name: string) =>
  araknet("/api/admin/llm/activate", { body: { name }, headers: tokenHeader() });

export const deleteProvider = (name: string) =>
  araknet("/api/admin/llm/" + encodeURIComponent(name), { method: "DELETE", headers: tokenHeader() });

export const testProvider = (name: string) =>
  araknet<AdminTestResponse>("/api/admin/llm/test", { body: { name }, headers: tokenHeader() });
