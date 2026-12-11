"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import { Paperclip, Plus, Send, Zap } from "lucide-react";
import { CocoonThread } from "@/components/ui/web-bg";
import { useAppStore } from "@/stores/app-store";

export interface ComposerHandle {
  focus(): void;
  /* If a turn didn't complete, hand the question back so one keypress resends it. */
  restoreDraft(question: string): void;
  /* Suggestion chips and landing drafts prefill; never auto-send. */
  fill(text: string): void;
}

interface ComposerProps {
  onSend: (question: string) => void;
  /* The tune key (model choice) rendered in the icon cluster. */
  tune?: React.ReactNode;
}

/* The glass composer from the references: Enter sends, Shift+Enter makes a
   newline. The textarea is uncontrolled so restoring a draft never fights
   the keyboard. The cost chip states the one true price: 1 answer. */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { onSend, tune },
  ref,
) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const busy = useAppStore((s) => s.busy);
  const showToast = useAppStore((s) => s.showToast);

  function autosize() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 190) + "px";
    // the send key breathes only while there is really something to send
    formRef.current?.setAttribute("data-hastext", String(Boolean(ta.value.trim())));
  }

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    restoreDraft: (question: string) => {
      const ta = taRef.current;
      if (!ta || ta.value.trim()) return;
      ta.value = question;
      autosize();
    },
    fill: (text: string) => {
      const ta = taRef.current;
      if (!ta) return;
      ta.value = text;
      autosize();
      ta.focus();
    },
  }));

  function clear() {
    const ta = taRef.current;
    if (!ta) return;
    ta.value = "";
    autosize();
    ta.focus();
  }

  function submit() {
    const ta = taRef.current;
    if (!ta) return;
    const question = ta.value.trim();
    if (!question || useAppStore.getState().busy) return;
    ta.value = "";
    autosize();
    onSend(question);
  }

  return (
    <form
      ref={formRef}
      className="composer"
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <CocoonThread />
      <textarea
        ref={taRef}
        rows={1}
        placeholder="Ask Araknet anything…"
        aria-label="Your question"
        autoComplete="off"
        onInput={autosize}
        onKeyDown={(ev) => {
          if (ev.key === "Enter" && !ev.shiftKey) {
            ev.preventDefault();
            submit();
          }
        }}
      />
      <div className="composerfoot">
        <div className="cf-group">
          <button type="button" className="iconbtn" aria-label="Start over" title="Start over" onClick={clear}>
            <Plus />
          </button>
          <button
            type="button"
            className="iconbtn"
            aria-label="Attach"
            title="Attach"
            onClick={() => showToast("Attachments aren't part of the demo yet.")}
          >
            <Paperclip />
          </button>
          {tune}
        </div>
        <div className="cf-group">
          <span className="costchip">
            <Zap /> 1 answer
          </span>
          <button className="send" type="submit" disabled={busy} aria-label="Send question">
            <Send />
          </button>
        </div>
      </div>
    </form>
  );
});
