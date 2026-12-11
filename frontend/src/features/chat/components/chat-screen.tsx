"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/app-shell";
import { SpiderMark } from "@/components/ui/spider-mark";
import { ask, modelsKey, useModels } from "@/features/chat/hooks";
import { getUserId, takeDraft } from "@/features/chat/session";
import { useChatsStore, nextTid, type ChatTurn } from "@/features/chat/store";
import { Composer, type ComposerHandle } from "@/features/chat/components/composer";
import { ModelPopover } from "@/features/chat/components/model-popover";
import { OutOfAnswersModal } from "@/features/chat/components/out-of-answers-modal";
import { ReceiptPanel } from "@/features/proof/components/receipt-panel";
import { setAnswersLeft } from "@/features/account/hooks";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

const SUGGESTIONS = ["Write code", "Break down a topic", "Explore an idea", "Solve a problem"];

export function ChatScreen() {
  const qc = useQueryClient();
  const chats = useChatsStore((s) => s.chats);
  const activeId = useChatsStore((s) => s.activeId);
  const active = chats.find((c) => c.id === activeId) ?? null;

  const setBusy = useAppStore((s) => s.setBusy);
  const showToast = useAppStore((s) => s.showToast);
  const [outOfAnswers, setOutOfAnswers] = useState(false);
  const [panelTid, setPanelTid] = useState<number | null>(null);

  const composerRef = useRef<ComposerHandle>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const userIdRef = useRef("");
  const [userId, setUserId] = useState("");
  const selectedModelRef = useRef("");
  const [selectedModel, setSelectedModel] = useState("");

  /* ---------- the roster of models users may pick from ---------- */
  const { data: modelsData } = useModels();
  const models = useMemo(
    () => (modelsData && Array.isArray(modelsData.models) ? modelsData.models : []),
    [modelsData],
  );

  function pickModel(name: string) {
    selectedModelRef.current = name;
    setSelectedModel(name);
  }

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
    setUserId(uid);
    const draft = takeDraft(); // a question typed on the landing page; never auto-sent
    if (draft) composerRef.current?.fill(draft);
    else composerRef.current?.focus();
  }, []);

  /* Keep the newest message in view. */
  useEffect(() => {
    const m = messagesRef.current;
    if (m) m.scrollTop = m.scrollHeight;
  }, [activeId, active?.turns]);

  /* ---------- ask flow ---------- */
  async function sendQuestion(chatId: string, question: string, n: number, tid: number) {
    const store = useChatsStore.getState;
    const getChat = () => store().chats.find((c) => c.id === chatId);
    try {
      const r = await ask({
        userId: userIdRef.current,
        sessionId: getChat()?.sessionId ?? "",
        messageN: n,
        question,
        ...(selectedModelRef.current ? { model: selectedModelRef.current } : {}),
      });
      store().mutateChat(chatId, (c) => ({
        ...c,
        nextN: n >= c.nextN ? n + 1 : c.nextN,
        turns: c.turns.map((t) =>
          t.tid === tid ? { ...t, state: "done" as const, a: r.answer, receipt: r.receipt, reveal: true } : t,
        ),
      }));
      store().persist();
      setAnswersLeft(qc, userIdRef.current, r.answersLeft);
    } catch (e) {
      const cls = errorClass(e);
      console.debug("ask", cls || "transport", errorMessage(e));
      if (cls === "refusal") {
        // 402: the slot was not consumed, reuse n. A refusal that names a
        // model means it became unavailable: same fixed treatment, but
        // refresh the roster so the picker re-offers what is still there.
        if (/model/i.test(errorMessage(e))) qc.invalidateQueries({ queryKey: modelsKey });
        store().mutateChat(chatId, (c) => ({ ...c, turns: c.turns.filter((t) => t.tid !== tid) }));
        const c = getChat();
        if (c && c.turns.length === 0) store().removeChat(chatId);
        setAnswersLeft(qc, userIdRef.current, 0);
        composerRef.current?.restoreDraft(question);
        setOutOfAnswers(true);
      } else if (cls === "settlement") {
        // 502: not charged; retry reuses the same n while new questions
        // take a fresh slot meanwhile
        store().mutateChat(chatId, (c) => ({
          ...c,
          nextN: n === c.nextN ? n + 1 : c.nextN,
          turns: c.turns.map((t) => (t.tid === tid ? { ...t, state: "retry" as const } : t)),
        }));
      } else {
        // transport / network: nothing consumed; hand the question back
        store().mutateChat(chatId, (c) => ({
          ...c,
          turns: c.turns.map((t) =>
            t.tid === tid
              ? {
                  ...t,
                  state: "failed" as const,
                  errorText: "Can't reach Araknet right now — give it a moment and try again.",
                }
              : t,
          ),
        }));
        composerRef.current?.restoreDraft(question);
      }
    }
  }

  function handleSend(question: string) {
    if (!question || useAppStore.getState().busy) return;
    const store = useChatsStore.getState();
    let chat = store.chats.find((c) => c.id === store.activeId);
    if (!chat) chat = store.createChat(question);
    const chatId = chat.id;
    const n = chat.nextN;
    const tid = nextTid();
    /* Optimistic: the question and the thinking dots land in the same
       render, before any request leaves. */
    useChatsStore.getState().mutateChat(chatId, (c) => ({
      ...c,
      turns: [...c.turns, { tid, n, q: question, state: "thinking" as const }],
    }));
    setBusy(true);
    useChatsStore.getState().persist({ chatId, n }); // reserve the slot before the request leaves
    void (async () => {
      try {
        await sendQuestion(chatId, question, n, tid);
      } finally {
        setBusy(false);
        composerRef.current?.focus();
      }
    })();
  }

  function handleRetry(tid: number) {
    if (useAppStore.getState().busy) return;
    const store = useChatsStore.getState();
    const chatId = store.activeId;
    const turn = store.chats.find((c) => c.id === chatId)?.turns.find((t) => t.tid === tid);
    if (!chatId || !turn) return;
    setBusy(true);
    store.mutateChat(chatId, (c) => ({
      ...c,
      turns: c.turns.map((t) => (t.tid === tid ? { ...t, state: "thinking" as const } : t)),
    }));
    void (async () => {
      try {
        await sendQuestion(chatId, turn.q, turn.n, tid);
      } finally {
        setBusy(false);
      }
    })();
  }

  async function copyAnswer(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied.");
    } catch {
      showToast("Clipboard unavailable — select the response text to copy it.");
    }
  }

  const panelTurn = active?.turns.find((t) => t.tid === panelTid);
  const tune =
    models.length > 0 ? <ModelPopover models={models} value={selectedModel} onChange={pickModel} /> : undefined;

  return (
    <AppShell title={active?.title ?? ""}>
      {active ? (
        <div className="chatlayout">
          <div className="conversation">
            <div className="messages" ref={messagesRef}>
              {active.turns.map((t) => (
                <TurnView
                  key={t.tid}
                  turn={t}
                  onCopy={() => copyAnswer(t.a ?? "")}
                  onHelpful={() => showToast("Feedback noted.")}
                  onReceipt={() => setPanelTid(panelTid === t.tid ? null : t.tid)}
                  onRetry={() => handleRetry(t.tid)}
                />
              ))}
            </div>
            <div className="bottomcomposer">
              <Composer ref={composerRef} onSend={handleSend} tune={tune} />
            </div>
          </div>
          {panelTurn?.receipt && (
            <ReceiptPanel userId={userId} receipt={panelTurn.receipt} onClose={() => setPanelTid(null)} />
          )}
        </div>
      ) : (
        <section className="newchat">
          <div className="spider" aria-hidden="true" />
          <h1>
            What&rsquo;s on your <em>mind?</em>
          </h1>
          <div className="tiny">ASK ANYTHING&ensp;·&ensp;EXPLORE FREELY</div>
          <Composer ref={composerRef} onSend={handleSend} tune={tune} />
          <div className="suggestions">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => composerRef.current?.fill(s + ": ")}>
                {s} ↗
              </button>
            ))}
          </div>
        </section>
      )}
      {outOfAnswers && <OutOfAnswersModal onClose={() => setOutOfAnswers(false)} />}
    </AppShell>
  );
}

function TurnView({
  turn,
  onCopy,
  onHelpful,
  onReceipt,
  onRetry,
}: {
  turn: ChatTurn;
  onCopy: () => void;
  onHelpful: () => void;
  onReceipt: () => void;
  onRetry: () => void;
}) {
  return (
    <>
      <div className="msg userq">{turn.q}</div>
      <div className="answer">
        <div className="avatar">
          <SpiderMark />
        </div>
        <div className="answer-body">
          {turn.state === "thinking" && (
            /* one text line tall: the swap to the answer never moves the layout */
            <span className="dots" role="img" aria-label="Thinking">
              <i />
              <i />
              <i />
            </span>
          )}
          {turn.state === "done" && (
            <>
              <div className={cn("response", turn.reveal && "reveal")}>{turn.a}</div>
              <div className="answer-actions">
                <button type="button" onClick={onCopy}>{"▢"} Copy</button>
                <button type="button" onClick={onHelpful}>{"♡"} Helpful</button>
                {turn.receipt && (
                  <button type="button" onClick={onReceipt}>{"◇"} Receipt</button>
                )}
              </div>
            </>
          )}
          {turn.state === "retry" && (
            <div className="notice">
              That one&rsquo;s on us — you weren&rsquo;t charged. Try again.{" "}
              <button type="button" className="smallbtn" onClick={onRetry}>
                Retry
              </button>
            </div>
          )}
          {turn.state === "failed" && <div className="notice">{turn.errorText}</div>}
        </div>
      </div>
    </>
  );
}
