"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ask, modelsKey, useModels } from "@/features/chat/hooks";
import {
  SAVE_KEY,
  type SavedTurn,
  getUserId,
  loadChat,
  newSessionId,
  reducedMotion,
  saveChat,
} from "@/features/chat/session";
import { ChatLog, type ChatItem } from "@/features/chat/components/chat-log";
import { Composer, type ComposerHandle } from "@/features/chat/components/composer";
import { ModelPicker } from "@/features/chat/components/model-picker";
import { BalancePill } from "@/features/account/components/balance-pill";
import { TopUpSheet } from "@/features/account/components/top-up-sheet";
import { CashOutDialog, type CashOutHandle } from "@/features/account/components/cash-out-dialog";
import { setAnswersLeft } from "@/features/account/hooks";
import { ProofPanel, type ProofHandle } from "@/features/proof/components/proof-panel";
import { Header } from "@/components/layout/header";
import { Toast } from "@/components/ui/toast";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";
import { useAppStore } from "@/stores/app-store";

export function ChatScreen() {
  const qc = useQueryClient();
  const [items, setItems] = useState<ChatItem[]>([]);
  const [userId, setUserId] = useState("");
  const [selectedModel, setSelectedModel] = useState("");

  /* Mutable session bookkeeping lives in refs: async handlers must always see
     the current values, never a stale render's. */
  const userIdRef = useRef("");
  const sessionIdRef = useRef("");
  const nextNRef = useRef(1);
  const completedRef = useRef<SavedTurn[]>([]); // completed turns this session
  const selectedModelRef = useRef("");
  const idSeq = useRef(0);
  const nextId = () => ++idSeq.current;

  const chatRef = useRef<HTMLDivElement>(null);
  const scrollTarget = useRef<{ id: number; auto?: boolean } | null>(null);
  const composerRef = useRef<ComposerHandle>(null);
  const topupRef = useRef<HTMLDialogElement>(null);
  const cashoutRef = useRef<CashOutHandle>(null);
  const proofRef = useRef<ProofHandle>(null);

  const setBusy = useAppStore((s) => s.setBusy);

  const setLeft = (n: number) => setAnswersLeft(qc, userIdRef.current, n);

  const save = (guardN?: number) =>
    saveChat(sessionIdRef.current, nextNRef.current, completedRef.current, guardN);

  function pickModel(name: string) {
    selectedModelRef.current = name;
    setSelectedModel(name);
  }

  /* ---------- the roster of models users may pick from ---------- */
  const { data: modelsData } = useModels();
  const models = useMemo(
    () => (modelsData && Array.isArray(modelsData.models) ? modelsData.models : []),
    [modelsData],
  );

  /* Keep the selection valid: prefer what the user picked, fall back to the
     operator's default, then the first entry, then none. */
  useEffect(() => {
    const keep = models.find((m) => m.name === selectedModelRef.current);
    const fallback = models.find((m) => m.name === modelsData?.default) ?? models[0];
    pickModel((keep ?? fallback)?.name ?? "");
  }, [models, modelsData]);

  /* ---------- boot ---------- */
  useEffect(() => {
    const uid = getUserId();
    userIdRef.current = uid;
    setUserId(uid); // the pill's balance query starts right away
    sessionIdRef.current = newSessionId(uid);

    /* Restore this tab's conversation after an accidental reload. */
    const saved = loadChat(uid);
    if (saved) {
      sessionIdRef.current = saved.sessionId;
      nextNRef.current = saved.nextN;
      completedRef.current = saved.messages;
      const restored = saved.messages.map<ChatItem>((m) =>
        m.role === "user"
          ? { id: nextId(), kind: "user", text: m.text }
          : { id: nextId(), kind: "bot", text: m.text, refHash: m.ref, reveal: false },
      );
      if (restored.length) {
        setItems(restored);
        scrollTarget.current = { id: restored[restored.length - 1].id, auto: true };
      }
    }
    composerRef.current?.focus();
  }, []);

  /* Scroll whichever row just changed into view, once it exists in the DOM. */
  useEffect(() => {
    const t = scrollTarget.current;
    if (!t) return;
    scrollTarget.current = null;
    const el = chatRef.current?.querySelector(`[data-id="${t.id}"]`);
    el?.scrollIntoView({ block: "end", behavior: t.auto || reducedMotion() ? "auto" : "smooth" });
  }, [items]);

  /* ---------- ask flow ---------- */
  async function sendQuestion(question: string, n: number, holderId: number) {
    try {
      const r = await ask({
        userId: userIdRef.current,
        sessionId: sessionIdRef.current,
        messageN: n,
        question,
        ...(selectedModelRef.current ? { model: selectedModelRef.current } : {}),
      });
      if (n >= nextNRef.current) nextNRef.current = n + 1;
      completedRef.current.push(
        { role: "user", text: question },
        { role: "bot", text: r.answer, ref: r.receipt?.paymentHash },
      );
      save();
      scrollTarget.current = { id: holderId };
      setItems((prev) =>
        prev.map((it) =>
          it.id === holderId
            ? { id: holderId, kind: "bot", text: r.answer, refHash: r.receipt?.paymentHash, reveal: true }
            : it,
        ),
      );
      setLeft(r.answersLeft);
    } catch (e) {
      const cls = errorClass(e);
      console.debug("ask", cls || "transport", errorMessage(e));
      if (cls === "refusal") {
        // 402: the slot was not consumed, reuse n. A refusal that names a
        // model means it became unavailable: same fixed copy, but refresh
        // the roster so the picker re-offers what is still there.
        if (/model/i.test(errorMessage(e))) qc.invalidateQueries({ queryKey: modelsKey });
        const nudgeId = nextId();
        scrollTarget.current = { id: nudgeId };
        setItems((prev) => prev.filter((it) => it.id !== holderId).concat({ id: nudgeId, kind: "nudge" }));
        setLeft(0);
        composerRef.current?.restoreDraft(question);
        topupRef.current?.showModal();
      } else if (cls === "settlement") {
        // 502: not charged; retry reuses the same n
        if (n === nextNRef.current) nextNRef.current = n + 1; // new questions take a fresh slot meanwhile
        scrollTarget.current = { id: holderId };
        setItems((prev) =>
          prev.map((it) => (it.id === holderId ? { id: holderId, kind: "retry", question, n } : it)),
        );
      } else {
        // transport / network: nothing consumed
        const errId = nextId();
        scrollTarget.current = { id: errId };
        setItems((prev) =>
          prev
            .filter((it) => it.id !== holderId)
            .concat({
              id: errId,
              kind: "syserr",
              text: "Can't reach Araknet right now — give it a moment and try again.",
            }),
        );
        composerRef.current?.restoreDraft(question);
      }
    }
  }

  async function handleSend(question: string) {
    if (!question || useAppStore.getState().busy) return;
    const n = nextNRef.current;
    /* Optimistic: the user bubble and the thinking dots land in the same
       render, before any request leaves. */
    const userRowId = nextId();
    const holderId = nextId();
    scrollTarget.current = { id: holderId };
    setItems((prev) => [
      ...prev,
      { id: userRowId, kind: "user", text: question },
      { id: holderId, kind: "thinking" },
    ]);
    setBusy(true);
    save(n); // reserve the slot before the request leaves
    try {
      await sendQuestion(question, n, holderId);
    } finally {
      setBusy(false);
      composerRef.current?.focus();
    }
  }

  async function handleRetry(holderId: number, question: string, n: number) {
    if (useAppStore.getState().busy) return;
    setBusy(true);
    setItems((prev) => prev.map((it) => (it.id === holderId ? { id: holderId, kind: "thinking" } : it)));
    try {
      await sendQuestion(question, n, holderId);
    } finally {
      setBusy(false);
    }
  }

  function newConversation() {
    sessionIdRef.current = newSessionId(userIdRef.current);
    nextNRef.current = 1;
    completedRef.current = [];
    sessionStorage.removeItem(SAVE_KEY);
    setItems([]);
    composerRef.current?.focus();
  }

  const focusComposer = () => composerRef.current?.focus();

  /* ---------- render ---------- */
  return (
    <>
      <Header
        pill={<BalancePill userId={userId} />}
        onTopUp={() => topupRef.current?.showModal()}
        onNewConversation={newConversation}
        onProof={() => proofRef.current?.open()}
        onCashOut={() => cashoutRef.current?.open()}
      />

      <main className="mx-auto max-w-[760px] px-4 pb-[140px] pt-[18px]">
        {items.length === 0 && (
          <div className="px-[10px] pb-5 pt-[11vh] text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/araknet-logo.jpeg"
              alt=""
              className="inline-block h-[84px] w-[84px] rounded-[22px] object-cover shadow-[0_0_0_1px_var(--color-line),0_14px_40px_rgba(0,0,0,.55)]"
            />
            <h2 className="mb-[6px] mt-[18px] text-[22px] font-bold tracking-[.4px]">Araknet</h2>
            <p className="m-0 text-[15px] text-dim">Ask anything. No subscription.</p>
          </div>
        )}
        <ChatLog
          items={items}
          logRef={chatRef}
          onRetry={handleRetry}
          onProof={(hash) => proofRef.current?.open(hash)}
          onTopUp={() => topupRef.current?.showModal()}
        />
      </main>

      <Composer
        ref={composerRef}
        onSend={handleSend}
        picker={
          models.length > 0 ? (
            <ModelPicker models={models} value={selectedModel} onChange={pickModel} />
          ) : undefined
        }
      />

      <TopUpSheet ref={topupRef} userId={() => userIdRef.current} onClose={focusComposer} />
      <CashOutDialog
        ref={cashoutRef}
        userId={() => userIdRef.current}
        onClose={focusComposer}
      />
      <ProofPanel ref={proofRef} userId={() => userIdRef.current} onClose={focusComposer} />
      <Toast />
    </>
  );
}
