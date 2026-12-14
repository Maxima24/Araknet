"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChartLine,
  Code,
  Copy,
  FileText,
  Globe,
  Lightbulb,
  MoreHorizontal,
  RefreshCw,
  Share,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { BrokenThread } from "@/components/ui/broken-thread";
import { SpiderMark } from "@/components/ui/spider-mark";
import { WebBg } from "@/components/ui/web-bg";
import { ask, modelsKey, useModels } from "@/features/chat/hooks";
import { affordableAlternative, readStoredModel, storeModel } from "@/features/chat/models";
import { getUserId, reducedMotion, takeDraft } from "@/features/chat/session";
import { useChatsStore, nextTid, type Chat, type ChatTurn } from "@/features/chat/store";
import { AnswerMarkdown, revealPlan, toPlainText } from "@/features/chat/components/answer-markdown";
import { Composer, type ComposerHandle } from "@/features/chat/components/composer";
import { ModelPopover } from "@/features/chat/components/model-popover";
import { OutOfAnswersModal } from "@/features/chat/components/out-of-answers-modal";
import { AnswerDetails } from "@/features/proof/components/answer-details";
import { ViewerPanel } from "@/features/viewer/components/viewer-panel";
import type { PageAsker, PageAskResult, PageRef } from "@/features/viewer/page-ask";
import { useViewerStore } from "@/features/viewer/store";
import { getAnswersLeft, setAnswersLeft, useBalance } from "@/features/account/hooks";
import { errorClass, errorMessage, errorShortfall, errorStatus } from "@/lib/data/araknet/client";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

/* the balance can't cover the chosen model's price */
interface Short {
  need: number;
  have: number;
  modelLabel?: string;
}

const SUGGESTIONS = [
  { label: "Write code", Icon: Code },
  { label: "Break down a topic", Icon: FileText },
  { label: "Explore an idea", Icon: Lightbulb },
  { label: "Solve a problem", Icon: ChartLine },
] as const;

const fmtClock = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

function fmtMeta(ms: number): string {
  const d = new Date(ms);
  const sameDay = d.toDateString() === new Date().toDateString();
  const day = sameDay ? "Today" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${day}, ${fmtClock(ms)}`;
}

export function ChatScreen() {
  const qc = useQueryClient();
  const router = useRouter();
  const chats = useChatsStore((s) => s.chats);
  const activeId = useChatsStore((s) => s.activeId);
  const openChat = useChatsStore((s) => s.openChat);
  const active = chats.find((c) => c.id === activeId) ?? null;

  const setBusy = useAppStore((s) => s.setBusy);
  const showToast = useAppStore((s) => s.showToast);
  const addUnread = useAppStore((s) => s.addUnread);
  const [short, setShort] = useState<Short | null>(null);
  const [panelTid, setPanelTid] = useState<number | null>(null);
  /* a new answer, said once to screen readers — the reveal is visual only */
  const [announced, setAnnounced] = useState("");
  const announceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function announce(text: string) {
    setAnnounced("");
    clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(() => setAnnounced(text), 60);
  }
  useEffect(() => () => clearTimeout(announceTimer.current), []);

  const composerRef = useRef<ComposerHandle>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const userIdRef = useRef("");
  const [userId, setUserId] = useState("");
  const selectedModelRef = useRef("");
  const [selectedModel, setSelectedModel] = useState("");
  const { data: balance } = useBalance(userId);

  /* ---------- the roster of models users may pick from ---------- */
  const { data: modelsData } = useModels();
  const models = useMemo(
    () => (modelsData && Array.isArray(modelsData.models) ? modelsData.models : []),
    [modelsData],
  );
  const currentModel = models.find((m) => m.name === selectedModel) ?? null;

  /* An explicit pick is remembered across visits; fallbacks are not, so a
     model that briefly leaves the roster is still preferred when it returns. */
  function pickModel(name: string, remember = false) {
    selectedModelRef.current = name;
    setSelectedModel(name);
    if (remember && name) storeModel(name);
  }

  /* Keep the selection valid: prefer what the user picked (this visit, then
     the remembered one), fall back to the operator's default, then the first
     entry, then none. */
  useEffect(() => {
    const keep =
      models.find((m) => m.name === selectedModelRef.current) ??
      models.find((m) => m.name === readStoredModel());
    const fallback = models.find((m) => m.name === modelsData?.default) ?? models[0];
    pickModel((keep ?? fallback)?.name ?? "");
  }, [models, modelsData]);

  /* ---------- the side panel: one slot, the viewer or Answer Details ---------- */
  const viewerOpen = useViewerStore((s) => s.index >= 0);
  const viewerExpanded = useViewerStore((s) => s.expanded);
  const closeViewer = useViewerStore((s) => s.close);
  useEffect(() => {
    if (viewerOpen) setPanelTid(null);
  }, [viewerOpen]);
  /* another chat, or leaving the chat screen, closes what was open */
  useEffect(() => closeViewer(), [activeId, closeViewer]);
  useEffect(() => () => useViewerStore.getState().close(), []);

  /* ---------- boot ---------- */
  const [greeting, setGreeting] = useState("");
  useEffect(() => {
    const uid = getUserId();
    userIdRef.current = uid;
    setUserId(uid);
    /* the greeting follows the visitor's real clock, set client-side only */
    const h = new Date().getHours();
    setGreeting(
      h < 5 ? "Late night thought?" : h < 12 ? "Good morning." : h < 18 ? "Good afternoon." : "Good evening.",
    );
    const draft = takeDraft(); // a question typed on the landing page; never auto-sent
    if (draft) composerRef.current?.fill(draft);
    else composerRef.current?.focus();
  }, []);

  /* Fresh chat (⌘K / sidebar): hand focus to the composer. */
  useEffect(() => {
    if (!activeId) composerRef.current?.focus();
  }, [activeId]);

  /* A question that wasn't answered goes back to the composer — after the
     render that may have swapped composers (a refused first question removes
     its chat, so the hero composer replaces the bottom one). */
  const [handedBack, setHandedBack] = useState<{ q: string } | null>(null);
  const handBack = (q: string) => setHandedBack({ q });
  useEffect(() => {
    if (handedBack) composerRef.current?.restoreDraft(handedBack.q);
  }, [handedBack]);

  /* Keep the newest message in view. */
  useEffect(() => {
    const m = messagesRef.current;
    if (m) m.scrollTop = m.scrollHeight;
  }, [activeId, active?.turns]);

  /* ---------- ask flow ---------- */
  /* `giveBack` returns an unanswered question to wherever it was typed: the
     composer, or the panel's ask row. The result tells the ask row how it went. */
  async function sendQuestion(
    chatId: string,
    question: string,
    n: number,
    tid: number,
    giveBack: (q: string) => void,
  ): Promise<PageAskResult> {
    const store = useChatsStore.getState;
    const getChat = () => store().chats.find((c) => c.id === chatId);
    const model = models.find((m) => m.name === selectedModelRef.current);
    const page = getChat()?.turns.find((t) => t.tid === tid)?.page;
    try {
      const r = await ask({
        userId: userIdRef.current,
        sessionId: getChat()?.sessionId ?? "",
        messageN: n,
        question,
        ...(selectedModelRef.current ? { model: selectedModelRef.current } : {}),
        ...(page ? { pageUrl: page.url } : {}),
      });
      /* what this reply really cost: the server says; an older server that
         doesn't say charged the model's listed price */
      const used =
        Number.isInteger(r.answersUsed) && (r.answersUsed as number) >= 0 ? (r.answersUsed as number) : (model?.price ?? 1);
      store().mutateChat(chatId, (c) => ({
        ...c,
        nextN: n >= c.nextN ? n + 1 : c.nextN,
        turns: c.turns
          /* earlier failed attempts at this same question are answered now */
          .filter((t) => !(t.state === "failed" && t.q === question && t.tid !== tid))
          .map((t) =>
            t.tid === tid
              ? {
                  ...t,
                  state: "done" as const,
                  a: r.answer,
                  receipt: r.receipt,
                  used,
                  model: model?.label,
                  settledAt: Date.now(),
                  reveal: true,
                  revealAt: Date.now(),
                }
              : t,
          ),
      }));
      store().persist();
      announce("Answer: " + toPlainText(r.answer));
      const before = getAnswersLeft(qc, userIdRef.current);
      const left =
        typeof r.answersLeft === "number" ? r.answersLeft : before !== null ? Math.max(0, before - used) : null;
      if (left !== null) setAnswersLeft(qc, userIdRef.current, left);
      addUnread(); // a real settled receipt the user hasn't viewed yet
      return { kind: "answered" };
    } catch (e) {
      const cls = errorClass(e);
      console.debug("ask", cls || "transport", errorMessage(e));
      if (cls === "refusal") {
        // 402/422: the slot was not consumed, reuse n; the question goes back.
        store().mutateChat(chatId, (c) => ({ ...c, turns: c.turns.filter((t) => t.tid !== tid) }));
        const c = getChat();
        if (c && c.turns.length === 0) store().removeChat(chatId);
        giveBack(question);
        if (errorStatus(e) === 422) {
          // the page couldn't be read as an article: nothing charged, said in voice
          const message = errorMessage(e) || "I can't read this page well enough to answer about it — try the original.";
          return { kind: "refused", message };
        }
        const gap = errorShortfall(e);
        if (gap) {
          // the server says exactly what the model needs and what is left
          setAnswersLeft(qc, userIdRef.current, gap.have);
          setShort({ need: gap.need, have: gap.have, modelLabel: model?.label });
        } else {
          // A refusal that names a model means it became unavailable: same
          // fixed treatment, but refresh the roster so the chip re-offers
          // what is still there.
          if (/model/i.test(errorMessage(e))) qc.invalidateQueries({ queryKey: modelsKey });
          setAnswersLeft(qc, userIdRef.current, 0);
          setShort({ need: model?.price ?? 1, have: 0, modelLabel: model?.label });
        }
        return { kind: "held" };
      } else if (cls === "settlement") {
        // 502: not charged; retry reuses the same n while new questions
        // take a fresh slot meanwhile
        store().mutateChat(chatId, (c) => ({
          ...c,
          nextN: n === c.nextN ? n + 1 : c.nextN,
          turns: c.turns.map((t) => (t.tid === tid ? { ...t, state: "retry" as const } : t)),
        }));
        return { kind: "failed" };
      } else {
        // transport / network: nothing consumed; hand the question back
        store().mutateChat(chatId, (c) => ({
          ...c,
          turns: c.turns.map((t) =>
            t.tid === tid
              ? {
                  ...t,
                  state: "failed" as const,
                  /* a retried turn carries its earlier tries forward */
                  attempts: t.attempts !== undefined ? t.attempts + 1 : 1,
                  errorText: "I couldn't reach my web just now — give me a moment and try again.",
                }
              : t,
          ),
        }));
        giveBack(question);
        return { kind: "failed" };
      }
    }
  }

  /* A question typed in the composer, or asked about a page from the side
     panel (`page`): the same turn, model, price, balance check and slot. */
  function handleSend(question: string, page?: PageRef): Promise<PageAskResult> {
    if (!question || useAppStore.getState().busy) return Promise.resolve({ kind: "held" });
    // the ask row keeps its own text; the composer gets its draft back
    const giveBack = page ? () => {} : handBack;
    /* Never send what the balance can't cover: the question goes back and
       the price is explained. (The server refuses the same case with a 402 —
       handled in sendQuestion — when the balance isn't known.) */
    const model = models.find((m) => m.name === selectedModelRef.current);
    const price = model?.price ?? 1;
    const have = getAnswersLeft(qc, userIdRef.current);
    if (have !== null && have < price) {
      giveBack(question);
      setShort({ need: price, have, modelLabel: model?.label });
      return Promise.resolve({ kind: "held" });
    }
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
      turns: [...c.turns, { tid, n, q: question, state: "thinking" as const, at: Date.now(), ...(page ? { page } : {}) }],
    }));
    setBusy(true);
    useChatsStore.getState().persist({ chatId, n }); // reserve the slot before the request leaves
    return (async () => {
      try {
        return await sendQuestion(chatId, question, n, tid, giveBack);
      } finally {
        setBusy(false);
        // a page question keeps focus in the panel, where it was asked
        if (!page) composerRef.current?.focus();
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
    store.mutateChat(chatId, (c) => {
      /* a collapsed run of identical failures is carried by this one retry;
         the tries so far ride along so the count stays honest if it fails again */
      const prior = c.turns
        .filter((t) => t.state === "failed" && t.q === turn.q)
        .reduce((sum, t) => sum + (t.attempts ?? 1), 0);
      return {
        ...c,
        turns: c.turns
          .filter((t) => !(t.state === "failed" && t.q === turn.q && t.tid !== tid))
          .map((t) =>
            t.tid === tid ? { ...t, state: "thinking" as const, ...(prior ? { attempts: prior } : {}) } : t,
          ),
      };
    });
    void (async () => {
      try {
        // a page question isn't handed to the composer: its card has Try again
        const r = await sendQuestion(chatId, turn.q, turn.n, tid, turn.page ? () => {} : handBack);
        if (r.kind === "refused") showToast(r.message);
      } finally {
        setBusy(false);
      }
    })();
  }

  async function copyText(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(done);
    } catch {
      showToast("Clipboard unavailable — select the text to copy it.");
    }
  }

  const panelTurn = active?.turns.find((t) => t.tid === panelTid);
  const have = balance?.answersLeft ?? null;
  const asker: PageAsker = {
    ask: (question, page) => handleSend(question, page),
    model: currentModel ? { label: currentModel.label, price: currentModel.price } : null,
  };
  const covered = viewerOpen && viewerExpanded; // the panel spread over the whole chat
  const tune = (
    <ModelPopover models={models} value={selectedModel} onChange={(name) => pickModel(name, true)} have={have} />
  );

  return (
    <AppShell
      title={active?.title ?? ""}
      headerLeft={active ? <ConversationHeader chat={active} onBack={() => openChat(null)} onShare={() => copyText(conversationText(active), "Conversation copied.")} /> : undefined}
    >
      {active ? (
        <div className={cn("chatlayout", covered && "covered")}>
          <div className="conversation" inert={covered}>
            <div className="messages" ref={messagesRef}>
              <div className="thread">
                {groupTurns(active.turns).map(({ turn: t, tries }, i, arr) => (
                  <TurnView
                    key={t.tid}
                    turn={t}
                    tries={tries}
                    isLast={i === arr.length - 1}
                    onCopy={() => copyText(t.a ?? "", "Copied.")}
                    onFeedback={() => showToast("Feedback noted.")}
                    onRegenerate={() => void handleSend(t.q, t.page)}
                    onDetails={() => {
                      closeViewer();
                      setPanelTid(panelTid === t.tid ? null : t.tid);
                    }}
                    onRetry={() => handleRetry(t.tid)}
                  />
                ))}
              </div>
            </div>
            <div className="bottomcomposer">
              <Composer ref={composerRef} onSend={(q) => void handleSend(q)} tune={tune} />
            </div>
          </div>
          {viewerOpen ? (
            <ViewerPanel asker={asker} />
          ) : (
            panelTurn?.receipt && (
              <AnswerDetails
                userId={userId}
                receipt={panelTurn.receipt}
                used={panelTurn.used ?? 1}
                modelLabel={panelTurn.model}
                onClose={() => setPanelTid(null)}
              />
            )
          )}
        </div>
      ) : (
        <section className="newchat">
          <WebBg />
          <div className="spider" aria-hidden="true" />
          {greeting && <div className="greet serif">{greeting}</div>}
          <h1>
            What&rsquo;s on your <em>mind?</em>
          </h1>
          <div className="tagline">
            ASK ANYTHING <i /> TOP AI <i /> BY THE ANSWER
          </div>
          <Composer ref={composerRef} onSend={(q) => void handleSend(q)} tune={tune} />
          <div className="suggestions">
            {SUGGESTIONS.map(({ label, Icon }) => (
              <button
                key={label}
                type="button"
                className="chip"
                onClick={() => composerRef.current?.fill(label + ": ")}
              >
                <Icon /> {label}
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="sr-only" aria-live="polite">
        {announced}
      </div>
      {short && (
        <OutOfAnswersModal
          need={short.need}
          have={short.have}
          modelLabel={short.modelLabel}
          alternative={affordableAlternative(models, selectedModel, short.have)}
          onSwitch={(name) => {
            pickModel(name, true);
            setShort(null);
            composerRef.current?.focus();
          }}
          onClose={() => setShort(null)}
        />
      )}
    </AppShell>
  );
}

/* The verified chip's mark: a web node whose radial threads draw themselves
   the moment the answer actually settles. */
function VNode() {
  return (
    <svg className="vnode" viewBox="0 0 20 20" aria-hidden="true">
      <line x1="10" y1="10" x2="10" y2="1" />
      <line x1="10" y1="10" x2="17.8" y2="5.5" />
      <line x1="10" y1="10" x2="17.8" y2="14.5" />
      <line x1="10" y1="10" x2="10" y2="19" />
      <line x1="10" y1="10" x2="2.2" y2="14.5" />
      <line x1="10" y1="10" x2="2.2" y2="5.5" />
      <circle className="ring" cx="10" cy="10" r="6.2" opacity="0.55" />
      <circle className="core" cx="10" cy="10" r="2.1" />
    </svg>
  );
}

function conversationText(chat: Chat): string {
  return chat.turns
    .filter((t) => t.state === "done")
    .map((t) => `Q: ${t.q}${t.page ? ` (about ${t.page.url})` : ""}\n\nA: ${t.a}`)
    .join("\n\n---\n\n");
}

function ConversationHeader({
  chat,
  onBack,
  onShare,
}: {
  chat: Chat;
  onBack: () => void;
  onShare: () => void;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const answered = chat.turns.filter((t) => t.state === "done").length;
  const messages = chat.turns.length + answered;
  const started = chat.turns[0]?.at ?? chat.createdAt;
  return (
    <>
      <button type="button" className="roundbtn" aria-label="Back" onClick={onBack}>
        <ArrowLeft />
      </button>
      <div className="min-w-0">
        <h3>{chat.title}</h3>
        <div className="chatmeta">
          {messages} message{messages === 1 ? "" : "s"} · {fmtMeta(started)}
        </div>
      </div>
      <div className="topactions">
        <button type="button" className="roundbtn sharebtn" aria-label="Copy conversation" title="Copy conversation" onClick={onShare}>
          <Share />
        </button>
        <div className="tunewrap">
        <button
          type="button"
          className="roundbtn"
          aria-label="More"
          aria-haspopup="true"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <MoreHorizontal />
        </button>
          {menuOpen && (
            <div className="tunepop top-[calc(100%+10px)] bottom-auto left-auto right-0" role="menu">
              <button type="button" onClick={() => router.push("/chats")}>
                View all chats
              </button>
              <button type="button" onClick={() => router.push("/receipts")}>
                Proof &amp; receipts
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function TurnView({
  turn,
  tries,
  isLast,
  onCopy,
  onFeedback,
  onRegenerate,
  onDetails,
  onRetry,
}: {
  turn: ChatTurn;
  tries: number;
  isLast: boolean;
  onCopy: () => void;
  onFeedback: () => void;
  onRegenerate: () => void;
  onDetails: () => void;
  onRetry: () => void;
}) {
  const busy = useAppStore((s) => s.busy);
  const isError = turn.state === "retry" || turn.state === "failed";
  /* Reveal an answer that has just arrived — paid and complete — word by
     word. Never for answers from history (no revealAt), never on a later
     re-mount (the moment has passed), never with reduced motion. The layout
     effect runs before paint, so the answer never flashes in full first. */
  const [revealing, setRevealing] = useState(false);
  useLayoutEffect(() => {
    if (!turn.revealAt || Date.now() - turn.revealAt > 400 || reducedMotion()) return;
    setRevealing(true);
    const t = setTimeout(() => setRevealing(false), revealPlan(turn.a ?? "").total + 300);
    return () => clearTimeout(t);
  }, [turn.revealAt, turn.a]);
  const errorCopy =
    turn.state === "retry"
      ? "That one's on us — you weren't charged."
      : tries > 1
        ? `Still can't reach my web — ${tries} tries. I'll be here.`
        : (turn.errorText ?? "");
  return (
    <div className={cn("turn", isLast && "last")}>
      <div className="userrow">
        <div className="userbubble">
          {turn.q}
          {turn.page && <PageChip page={turn.page} />}
        </div>
        <div className="userav">A</div>
      </div>
      {turn.at && (
        <div className="usertime">
          {fmtClock(turn.at)} <span className="ticks">{turn.state === "done" ? "✓✓" : "✓"}</span>
        </div>
      )}
      {isError ? (
        /* a failure is not an answer: quieter card, broken thread, no spider */
        <div className="errorrow">
          <BrokenThread />
          <div className="errorcard">
            <p>{errorCopy}</p>
            <div className="errorfoot">
              <button type="button" className="smallbtn" disabled={busy} onClick={onRetry}>
                Try again
              </button>
              {turn.at && <span className="errtime">{fmtClock(turn.at)}</span>}
            </div>
          </div>
        </div>
      ) : (
        <div className="answerrow">
          <div className={cn("avatar", turn.reveal && "breathe")}>
            <SpiderMark />
          </div>
          <div className="answercard">
            {turn.state === "thinking" && (
              /* one text line tall: the swap to the answer never moves the layout.
                 Shown only while we genuinely wait; reduced motion gets the dots. */
              <span className="weave" role="img" aria-label="Weaving your answer">
                {/* silk undulates — it is never a flat rule */}
                <svg className="weaveline" viewBox="0 0 128 10" preserveAspectRatio="none" aria-hidden="true">
                  <path
                    d="M0 5.4 Q 11 2.6, 23 5 T 47 4.6 T 70 5.6 T 95 4.4 T 128 5.2"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
                <span className="dots">
                  <i />
                  <i />
                  <i />
                </span>
                <span className="weavetxt">weaving your answer…</span>
              </span>
            )}
            {turn.state === "done" && (
              <>
                <AnswerMarkdown text={turn.a ?? ""} reveal={revealing} />
                <div className="answerfoot">
                  <div className="afoot">
                    <button type="button" className="iconbtn" aria-label="Copy answer" onClick={onCopy}>
                      <Copy />
                    </button>
                    <button type="button" className="iconbtn" aria-label="Helpful" onClick={onFeedback}>
                      <ThumbsUp />
                    </button>
                    <button type="button" className="iconbtn" aria-label="Not helpful" onClick={onFeedback}>
                      <ThumbsDown />
                    </button>
                    <button type="button" className="iconbtn" aria-label="Ask again" onClick={onRegenerate}>
                      <RefreshCw />
                    </button>
                  </div>
                  {turn.receipt && (
                    <button
                      type="button"
                      className={cn("verifiedtag", turn.reveal && "fresh")}
                      onClick={onDetails}
                    >
                      <VNode /> Verified response
                      {turn.settledAt && (
                        <>
                          <span className="sep">|</span> {fmtClock(turn.settledAt)}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* The page a question was asked about — tap to open it in the panel again. */
function PageChip({ page }: { page: PageRef }) {
  const name = page.title || page.host;
  return (
    <button
      type="button"
      className="pagechip"
      title={page.url}
      aria-label={`About: ${name}${page.host && page.title ? `, ${page.host}` : ""}. Open this page`}
      onClick={() => useViewerStore.getState().open({ kind: "web", url: page.url })}
    >
      <Globe aria-hidden="true" />
      <span className="pagechip-k">About:</span>
      <span className="pagechip-t">{name}</span>
      {page.host && page.title && <span className="pagechip-h">· {page.host}</span>}
    </button>
  );
}

/* Consecutive identical failures fold into one card with an attempt count;
   a new, different question always starts fresh. */
function groupTurns(turns: ChatTurn[]): Array<{ turn: ChatTurn; tries: number }> {
  const out: Array<{ turn: ChatTurn; tries: number }> = [];
  for (const t of turns) {
    const prev = out[out.length - 1];
    if (t.state === "failed" && prev && prev.turn.state === "failed" && prev.turn.q === t.q) {
      prev.turn = t; // the latest attempt speaks (and carries the latest time)
      prev.tries += t.attempts ?? 1;
    } else {
      out.push({ turn: t, tries: t.attempts ?? 1 });
    }
  }
  return out;
}
