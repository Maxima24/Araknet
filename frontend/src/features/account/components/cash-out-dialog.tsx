"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { cashOut, getAnswersLeft, setAnswersLeft } from "@/features/account/hooks";
import { errorClass } from "@/lib/data/araknet/client";
import { btn, ghost } from "@/components/ui/buttons";

export interface CashOutHandle {
  open(): void;
}

interface CashOutDialogProps {
  userId: () => string;
  onClose: () => void;
}

/* Cash out counts answers, never currency — the exact figures live in the
   proof panel. */
export const CashOutDialog = forwardRef<CashOutHandle, CashOutDialogProps>(function CashOutDialog(
  { userId, onClose },
  ref,
) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [confirmHidden, setConfirmHidden] = useState(true);
  const [busy, setBusy] = useState(false);

  useImperativeHandle(ref, () => ({
    open() {
      const n = getAnswersLeft(qc, userId());
      if (!n) {
        setText("You have no unused answers to return.");
        setConfirmHidden(true);
      } else {
        setText(`Return your ${n} unused answer${n === 1 ? "" : "s"}?`);
        setConfirmHidden(false);
      }
      dlgRef.current?.showModal();
    },
  }));

  async function confirm() {
    const n = getAnswersLeft(qc, userId());
    setBusy(true);
    try {
      await cashOut(userId());
      setAnswersLeft(qc, userId(), 0);
      setText(
        `Done — your ${n} unused answer${n === 1 ? "" : "s"} were returned. ` +
          "The exact figures are in the proof panel.",
      );
      setConfirmHidden(true);
    } catch (e) {
      setText(
        errorClass(e) === "refusal"
          ? "You have no unused answers to return."
          : "Couldn't cash out right now — try again.",
      );
      setConfirmHidden(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dlgRef}
      aria-labelledby="cashout-title"
      onClose={onClose}
      className="w-[calc(100%-32px)] max-w-[420px] rounded-2xl border border-line bg-panel p-[22px] text-text"
    >
      <h3 id="cashout-title" className="m-0 mb-2 text-[17px] font-bold">
        Cash out
      </h3>
      <p className="my-[6px]">{text}</p>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={ghost} onClick={() => dlgRef.current?.close()}>
          Cancel
        </button>
        {!confirmHidden && (
          <button type="button" className={btn} disabled={busy} onClick={confirm}>
            Return answers
          </button>
        )}
      </div>
    </dialog>
  );
});
