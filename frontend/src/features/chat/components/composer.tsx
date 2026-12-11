"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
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
  /* Extra control (the model popover) rendered in the composer foot. */
  tune?: React.ReactNode;
}

/* The prototype composer: Enter sends, Shift+Enter makes a newline. The
   textarea is uncontrolled so restoring a draft never fights the keyboard. */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { onSend, tune },
  ref,
) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const busy = useAppStore((s) => s.busy);

  function autosize() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 180) + "px";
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
      className="composer"
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
    >
      <textarea
        ref={taRef}
        rows={2}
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
        <div className="flex items-center gap-[10px]">
          <span className="muted text-[12px]">Your curiosity, your pace.</span>
          {tune}
        </div>
        <button className="send" type="submit" disabled={busy} aria-label="Send question">
          {"↗"}
        </button>
      </div>
    </form>
  );
});
