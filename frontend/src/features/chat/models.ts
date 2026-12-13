import type { ModelChoice, ModelsResponse } from "@/lib/data/types";

/* Models, as users see them: a name, a few words, and a price in answers.
   Every price shown anywhere comes from here. */

export const MODEL_KEY = "araknetModel";

/* "1 answer", "3 answers" */
export const answersText = (n: number) => `${n} answer${n === 1 ? "" : "s"}`;

/* An entry from GET /api/models, made whole: a server that predates prices
   sends name + label only, and every model then costs the one answer it did. */
export function normalizeModels(raw: unknown): ModelsResponse {
  const r = (raw ?? {}) as { models?: unknown; default?: unknown };
  const list = Array.isArray(r.models) ? r.models : [];
  const models: ModelChoice[] = list
    .filter((m): m is Record<string, unknown> => !!m && typeof m === "object" && typeof m.name === "string")
    .map((m) => ({
      name: m.name as string,
      label: typeof m.label === "string" && m.label ? m.label : (m.name as string),
      description: typeof m.description === "string" ? m.description : "",
      price: Number.isInteger(m.price) && (m.price as number) >= 1 ? (m.price as number) : 1,
      thinking: m.thinking === true,
    }));
  return { models, default: typeof r.default === "string" ? r.default : "" };
}

/* The user's own pick survives reloads; it is only honoured while that
   model is still on the roster. */
export function readStoredModel(): string {
  try {
    return localStorage.getItem(MODEL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function storeModel(name: string): void {
  try {
    localStorage.setItem(MODEL_KEY, name);
  } catch {
    /* storage blocked: the pick just lasts this visit */
  }
}

/* The best model the user can afford right now, other than the one they
   chose — the "switch to" offer when their balance is short. */
export function affordableAlternative(models: ModelChoice[], current: string, have: number): ModelChoice | null {
  const fits = models.filter((m) => m.name !== current && m.price <= have);
  if (fits.length === 0) return null;
  return fits.reduce((best, m) => (m.price > best.price ? m : best));
}
