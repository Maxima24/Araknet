"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, X, Zap } from "lucide-react";
import { answersText } from "@/features/chat/models";
import { QUICK_ASKS, type PageAsker, type PageRef } from "@/features/viewer/page-ask";
import { useViewerStore } from "@/features/viewer/store";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

type Note = { tone: "wait" | "done" | "warn"; text: string };

/* "Ask about this page": a question, or one of three quick ones, sent as a
   normal turn in the conversation — same model, same price, same balance
   check. The answer lands in the chat; the page stays open here. */
export function AskRow({ page, asker, onHide }: { page: PageRef; asker: PageAsker; onHide: () => void }) {
  const busy = useAppStore((s) => s.busy);
  const [text, setText] = useState("");
  const [note, setNote] = useState<Note | null>(null);
  const [pending, setPending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  async function send(raw: string) {
    const question = raw.trim();
    if (!question || busy || pending) return;
    setPending(true);
    setText("");
    setNote({ tone: "wait", text: "Weaving your answer in the chat…" });
    // expanded, the chat is hidden: shrink back so the answer is seen arriving
    const viewer = useViewerStore.getState();
    if (viewer.expanded) viewer.setExpanded(false);
    const r = await asker.ask(question, page);
    setPending(false);
    if (r.kind === "answered") {
      setNote({ tone: "done", text: "Answered in the chat." });
      return;
    }
    setText(question); // not answered: the question stays here to send again
    if (r.kind === "refused") setNote({ tone: "warn", text: r.message });
    else if (r.kind === "failed") setNote({ tone: "warn", text: "I couldn't reach my web just now — try again in a moment." });
    else setNote(null);
  }

  const blocked = busy || pending;

  return (
    <form
      className="vw-ask"
      aria-label="Ask about this page"
      onSubmit={(ev) => {
        ev.preventDefault();
        void send(text);
      }}
    >
      <div className="vw-ask-top">
        <div className="vw-ask-chips">
          {QUICK_ASKS.map((c) => (
            <button key={c.label} type="button" className="vw-chip" disabled={blocked} onClick={() => void send(c.question)}>
              {c.label}
            </button>
          ))}
        </div>
        {asker.model && (
          <span className="vw-ask-cost" title={`${asker.model.label} answers this`}>
            <Zap aria-hidden="true" /> {answersText(asker.model.price)}
          </span>
        )}
        <button type="button" className="vw-ask-hide" aria-label="Hide" title="Hide" onClick={onHide}>
          <X />
        </button>
      </div>
      <div className="vw-ask-field">
        <input
          ref={inputRef}
          value={text}
          maxLength={2000}
          placeholder="Ask about this page…"
          aria-label="Your question about this page"
          enterKeyHint="send"
          onChange={(ev) => setText(ev.currentTarget.value)}
          onKeyDown={(ev) => {
            if (ev.key === "Escape") {
              ev.preventDefault(); // Esc folds the ask row away, not the panel
              ev.stopPropagation();
              onHide();
            }
          }}
        />
        <button type="submit" className="vw-ask-send" aria-label="Ask" title="Ask" disabled={blocked || !text.trim()}>
          <ArrowUp />
        </button>
      </div>
      {note && (
        <p className={cn("vw-ask-note", note.tone)} role="status">
          {note.text}
          {note.tone === "done" && (
            /* where the panel covers the chat, one tap shows the answer;
               the page chip on the question brings this page back */
            <button type="button" className="vw-ask-show" onClick={() => useViewerStore.getState().close()}>
              Show chat
            </button>
          )}
        </p>
      )}
    </form>
  );
}
