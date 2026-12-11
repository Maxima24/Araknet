/* Identity. userId survives reloads (localStorage); each chat carries its own
   fresh sessionId derived from it. */

export const DRAFT_KEY = "araknetDraft";

export function getUserId(): string {
  let id = localStorage.getItem("araknetUser");
  if (!id) {
    id = "u_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    localStorage.setItem("araknetUser", id);
  }
  return id;
}

export function newSessionId(userId: string): string {
  return userId + "." + Date.now().toString(36);
}

/* A question typed on the landing page rides along to /chat as a draft —
   never auto-sent, so nothing is ever spent without a deliberate keypress. */
export function stashDraft(question: string): void {
  try {
    sessionStorage.setItem(DRAFT_KEY, question);
  } catch {
    /* storage blocked: the visitor just retypes */
  }
}

export function takeDraft(): string {
  try {
    const d = sessionStorage.getItem(DRAFT_KEY) ?? "";
    sessionStorage.removeItem(DRAFT_KEY);
    return d;
  } catch {
    return "";
  }
}

export function reducedMotion(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
