import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { AskResponse, ModelsResponse } from "@/lib/data/types";

export const modelsKey = ["models"] as const;

export const fetchModels = () => araknet<ModelsResponse>("/api/models");

/* The roster of answer models the operator has enabled. If the list is empty
   or the fetch fails, no picker exists at all — zero machinery visible. */
export function useModels() {
  return useQuery({ queryKey: modelsKey, queryFn: fetchModels });
}

export interface AskRequest {
  userId: string;
  sessionId: string;
  messageN: number;
  question: string;
  model?: string;
}

export const ask = (body: AskRequest) => araknet<AskResponse>("/api/ask", { body });
