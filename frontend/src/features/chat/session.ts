/* Identity & session.
   userId survives reloads (localStorage); sessionId is fresh per page load.
   messageN starts at 1 per session and only advances when a slot is actually
   consumed (success) or deliberately abandoned after a settlement failure,
   so retries can never double-charge. */

export const SAVE_KEY = "araknetChat";

export interface SavedTurn {
  role: "user" | "bot";
  text: string;
  ref?: string;
}

export interface SavedChat {
  sessionId: string;
  nextN: number;
  messages: SavedTurn[];
}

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

/* Conversation survives an accidental reload (same tab only). `guardN`
   reserves a slot before the request leaves, so a reload mid-request can
   never reuse a slot the server may already have consumed. */
export function saveChat(sessionId: string, nextN: number, messages: SavedTurn[], guardN?: number): void {
  try {
    sessionStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        sessionId,
        nextN: Math.max(nextN, (guardN ?? 0) + 1),
        messages,
      }),
    );
  } catch {
    /* storage full or blocked: the chat just won't survive a reload */
  }
}

export function loadChat(userId: string): SavedChat | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? "null") as SavedChat | null;
    if (
      s &&
      typeof s.sessionId === "string" &&
      s.sessionId.startsWith(userId + ".") &&
      Array.isArray(s.messages)
    ) {
      return {
        sessionId: s.sessionId,
        nextN: Math.max(1, Number(s.nextN) || 1),
        messages: s.messages.filter((m) => m && typeof m.text === "string"),
      };
    }
  } catch {
    sessionStorage.removeItem(SAVE_KEY);
  }
  return null;
}

export function reducedMotion(): boolean {
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}
