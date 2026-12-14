import { create } from "zustand";
import { getUserId, newSessionId } from "@/features/chat/session";
import { readPageRef, type PageRef } from "@/features/viewer/page-ask";
import type { Receipt } from "@/lib/data/types";

/* Multi-chat state. Each chat is one backend session: its own sessionId and
   its own message counter (nextN). The counter only advances when a slot is
   actually consumed (success) or deliberately abandoned after a settlement
   failure, so retries can never double-charge.

   Completed turns persist in localStorage; in-flight, retry and failed turns
   live in memory only. A chat with no completed turns is never persisted —
   if it is lost to a reload, its fresh sessionId goes with it, so a reused
   slot number can never collide with anything the server has seen. */

export type TurnState = "thinking" | "done" | "retry" | "failed";

let tidSeq = 0;
export const nextTid = () => ++tidSeq;

export interface ChatTurn {
  tid: number; // local render identity (a retried turn keeps its tid)
  n: number; // the reserved slot for this turn
  q: string;
  state: TurnState;
  a?: string;
  receipt?: Receipt;
  used?: number; // answers this reply cost (its model's price)
  model?: string; // the model's display label when it answered
  page?: PageRef; // asked about this web page (from the side panel)
  at?: number; // when the question was sent (real clock)
  settledAt?: number; // when the answer arrived (real clock)
  reveal?: boolean; // animate only freshly arrived answers
  revealAt?: number; // when a fresh answer arrived this session (never stored)
  errorText?: string; // fixed humanized copy, in-memory only
  attempts?: number; // how many real tries this failed turn stands for
}

export interface Chat {
  id: string;
  title: string;
  sessionId: string;
  nextN: number;
  createdAt: number;
  turns: ChatTurn[];
}

export const CHATS_KEY = "araknetChats";

function readStored(userId: string): Chat[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CHATS_KEY) ?? "null") as { chats?: Chat[] } | null;
    if (!raw || !Array.isArray(raw.chats)) return [];
    return raw.chats
      .filter(
        (c) =>
          c &&
          typeof c.id === "string" &&
          typeof c.sessionId === "string" &&
          c.sessionId.startsWith(userId + ".") &&
          Array.isArray(c.turns),
      )
      .map((c) => ({
        id: c.id,
        title: String(c.title ?? ""),
        sessionId: c.sessionId,
        nextN: Math.max(1, Number(c.nextN) || 1),
        createdAt: Number(c.createdAt) || 0,
        turns: c.turns
          .filter((t) => t && typeof t.q === "string" && typeof t.a === "string")
          .map((t) => ({
            tid: nextTid(),
            n: Number(t.n) || 0,
            q: t.q,
            state: "done" as const,
            a: t.a,
            receipt: t.receipt,
            used: Number.isInteger(t.used) && (t.used as number) >= 1 ? t.used : undefined,
            model: typeof t.model === "string" ? t.model : undefined,
            page: readPageRef(t.page),
            at: t.at,
            settledAt: t.settledAt,
          })),
      }));
  } catch {
    return [];
  }
}

interface ChatsState {
  chats: Chat[];
  activeId: string | null;
  loaded: boolean;
  load: () => void;
  openChat: (id: string | null) => void;
  createChat: (firstQuestion: string) => Chat;
  removeChat: (id: string) => void;
  mutateChat: (id: string, fn: (c: Chat) => Chat) => void;
  /* Write completed turns to storage. `guard` reserves a slot BEFORE its
     request leaves, so a reload mid-request can never reuse a slot the
     server may already have consumed. */
  persist: (guard?: { chatId: string; n: number }) => void;
  clearAll: () => void;
}

export const useChatsStore = create<ChatsState>((set, get) => ({
  chats: [],
  activeId: null,
  loaded: false,

  load: () => {
    if (get().loaded) return;
    set({ chats: readStored(getUserId()), loaded: true });
  },

  openChat: (id) => set({ activeId: id }),

  createChat: (firstQuestion) => {
    const userId = getUserId();
    const chat: Chat = {
      id: "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      title: firstQuestion.slice(0, 40),
      sessionId: newSessionId(userId),
      nextN: 1,
      createdAt: Date.now(),
      turns: [],
    };
    set((s) => ({ chats: [chat, ...s.chats], activeId: chat.id }));
    return chat;
  },

  removeChat: (id) =>
    set((s) => ({
      chats: s.chats.filter((c) => c.id !== id),
      activeId: s.activeId === id ? null : s.activeId,
    })),

  mutateChat: (id, fn) =>
    set((s) => ({ chats: s.chats.map((c) => (c.id === id ? fn(c) : c)) })),

  persist: (guard) => {
    try {
      const stored = get()
        .chats.map((c) => ({
          id: c.id,
          title: c.title,
          sessionId: c.sessionId,
          nextN:
            guard && guard.chatId === c.id ? Math.max(c.nextN, guard.n + 1) : c.nextN,
          createdAt: c.createdAt,
          turns: c.turns
            .filter((t) => t.state === "done")
            .map((t) => ({
              n: t.n,
              q: t.q,
              a: t.a,
              receipt: t.receipt,
              used: t.used,
              model: t.model,
              page: t.page,
              at: t.at,
              settledAt: t.settledAt,
            })),
        }))
        .filter((c) => c.turns.length > 0);
      localStorage.setItem(CHATS_KEY, JSON.stringify({ chats: stored }));
    } catch {
      /* storage full or blocked: chats just won't survive a reload */
    }
  },

  clearAll: () => {
    try {
      localStorage.removeItem(CHATS_KEY);
    } catch {
      /* nothing to clear */
    }
    set({ chats: [], activeId: null });
  },
}));
