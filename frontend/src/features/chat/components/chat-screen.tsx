"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChartLine,
  Code,
  Copy,
  FileText,
  Lightbulb,
  MoreHorizontal,
  RefreshCw,
  Share,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { SpiderMark } from "@/components/ui/spider-mark";
import { WebBg } from "@/components/ui/web-bg";
import { ask, modelsKey, useModels } from "@/features/chat/hooks";
import { getUserId, takeDraft } from "@/features/chat/session";
import { useChatsStore, nextTid, type Chat, type ChatTurn } from "@/features/chat/store";
import { AnswerMarkdown } from "@/features/chat/components/answer-markdown";
import { Composer, type ComposerHandle } from "@/features/chat/components/composer";
import { ModelPopover } from "@/features/chat/components/model-popover";
import { OutOfAnswersModal } from "@/features/chat/components/out-of-answers-modal";
import { AnswerDetails } from "@/features/proof/components/answer-details";
import { setAnswersLeft } from "@/features/account/hooks";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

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
        turns: c.turns
          /* earlier failed attempts at this same question are answered now */
          .filter((t) => !(t.state === "failed" && t.q === question && t.tid !== tid))
          .map((t) =>
            t.tid === tid
              ? { ...t, state: "done" as const, a: r.answer, receipt: r.receipt, settledAt: Date.now(), reveal: true }
              : t,
          ),
      }));
      store().persist();
      setAnswersLeft(qc, userIdRef.current, r.answersLeft);
      addUnread(); // a real settled receipt the user hasn't viewed yet
    } catch (e) {
      const cls = errorClass(e);
      console.debug("ask", cls || "transport", errorMessage(e));
      if (cls === "refusal") {
        // 402: the slot was not consumed, reuse n. A refusal that names a
        // model means it became unavailable: same fixed treatment, but
        // refresh the roster so the tune key re-offers what is still there.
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
                  /* a retried turn carries its earlier tries forward */
                  attempts: t.attempts !== undefined ? t.attempts + 1 : 1,
                  errorText: "I couldn't reach my web just now — give me a moment and try again.",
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
      turns: [...c.turns, { tid, n, q: question, state: "thinking" as const, at: Date.now() }],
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
        await sendQuestion(chatId, turn.q, turn.n, tid);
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
  const tune = <ModelPopover models={models} value={selectedModel} onChange={pickModel} />;

  return (
    <AppShell
      title={active?.title ?? ""}
      headerLeft={active ? <ConversationHeader chat={active} onBack={() => openChat(null)} onShare={() => copyText(conversationText(active), "Conversation copied.")} /> : undefined}
    >
      {active ? (
        <div className="chatlayout">
          <div className="conversation">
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
                    onRegenerate={() => handleSend(t.q)}
                    onDetails={() => setPanelTid(panelTid === t.tid ? null : t.tid)}
                    onRetry={() => handleRetry(t.tid)}
                  />
                ))}
              </div>
            </div>
            <div className="bottomcomposer">
              <Composer ref={composerRef} onSend={handleSend} tune={tune} />
            </div>
          </div>
          {panelTurn?.receipt && (
            <AnswerDetails userId={userId} receipt={panelTurn.receipt} onClose={() => setPanelTid(null)} />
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
            ASK ANYTHING <i /> GET ANSWERS <i /> PAY PER THOUGHT
          </div>
          <Composer ref={composerRef} onSend={handleSend} tune={tune} />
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
      {outOfAnswers && <OutOfAnswersModal onClose={() => setOutOfAnswers(false)} />}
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
    .map((t) => `Q: ${t.q}\n\nA: ${t.a}`)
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
  const errorCopy =
    turn.state === "retry"
      ? "That one's on us — you weren't charged."
      : tries > 1
        ? `Still can't reach my web — ${tries} tries. I'll be here.`
        : (turn.errorText ?? "");
  return (
    <div className={cn("turn", isLast && "last")}>
      <div className="userrow">
        <div className="userbubble">{turn.q}</div>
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
                <div className={cn(turn.reveal && "reveal")}>
                  <AnswerMarkdown text={turn.a ?? ""} />
                </div>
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

/* A broken thread — the glyph for a failure that is nobody's answer. */
function BrokenThread() {
  return (
    <svg className="brokenthread" viewBox="0 0 26 26" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeWidth="1.3" strokeLinecap="round">
        <path d="M3 4 C 8 7.5, 10 11, 11 14.5" />
        <path d="M15.5 18.5 C 18.5 20.8, 21 22, 23 22.8" />
        <path d="M11 14.5 q -2.4 1.4 -3.2 3.2" />
        <path d="M15.5 18.5 q 1.2 -2.6 3 -3.4" />
      </g>
    </svg>
  );
}
