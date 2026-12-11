"use client";

import { forwardRef, useImperativeHandle, useRef } from "react";
import { useAppStore } from "@/stores/app-store";

export interface ComposerHandle {
  focus(): void;
  /* If a turn didn't complete, hand the question back so one keypress resends it. */
  restoreDraft(question: string): void;
}

interface ComposerProps {
  onSend: (question: string) => void;
  /* Optional extra control (the model picker) rendered beside the send key.
     When absent, the row holds nothing but the question and the key. */
  picker?: React.ReactNode;
}

/* Auto-growing composer: Enter sends, Shift+Enter makes a newline. The
   textarea is uncontrolled so restoring a draft never fights the keyboard. */
export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer(
  { onSend, picker },
  ref,
) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const busy = useAppStore((s) => s.busy);

  function autosize() {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 160) + "px";
  }

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    restoreDraft: (question: string) => {
      const ta = taRef.current;
      if (!ta || ta.value.trim()) return;
      ta.value = question;
      autosize();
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
      onSubmit={(ev) => {
        ev.preventDefault();
        submit();
      }}
      className="fixed bottom-0 left-0 right-0 px-4 pt-[26px] pb-5 bg-[linear-gradient(transparent,var(--color-bg)_42%)]"
    >
      <div className="mx-auto flex max-w-[760px] items-end gap-2 rounded-2xl border border-line bg-panel p-2 pl-4 focus-within:border-accent">
        <textarea
          ref={taRef}
          rows={1}
          placeholder="Ask anything…"
          autoComplete="off"
          aria-label="Your question"
          onInput={autosize}
          onKeyDown={(ev) => {
            if (ev.key === "Enter" && !ev.shiftKey) {
              ev.preventDefault();
              submit();
            }
          }}
          className="max-h-40 flex-1 resize-none border-0 bg-transparent py-[6px] text-text outline-none"
        />
        {picker}
        <button
          type="submit"
          disabled={busy}
          aria-label="Send"
          className="h-[38px] w-[38px] flex-none rounded-[11px] border-0 bg-accent text-[15px] text-white hover:bg-accent-deep pointer-coarse:h-11 pointer-coarse:w-11"
        >
          {"➤"}
        </button>
      </div>
    </form>
  );
});
