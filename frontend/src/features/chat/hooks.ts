import { useQuery } from "@tanstack/react-query";
import { normalizeModels } from "@/features/chat/models";
import { araknet } from "@/lib/data/araknet/client";
import type { AskResponse, ModelsResponse } from "@/lib/data/types";

export const modelsKey = ["models"] as const;

export const fetchModels = async (): Promise<ModelsResponse> =>
  normalizeModels(await araknet<unknown>("/api/models"));

/* The roster of answer models the operator has enabled, each with its price
   in answers. If the list is empty or the fetch fails, no picker exists at
   all — zero machinery visible. */
export function useModels() {
  return useQuery({ queryKey: modelsKey, queryFn: fetchModels });
}

export interface AskRequest {
  userId: string;
  sessionId: string;
  messageN: number;
  question: string;
  model?: string;
  /* "ask about this page": the http(s) page the question is about */
  pageUrl?: string;
}

export const ask = (body: AskRequest) => araknet<AskResponse>("/api/ask", { body });
