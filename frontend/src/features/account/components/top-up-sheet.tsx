"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { setAnswersLeft, topUp } from "@/features/account/hooks";
import { useAppStore } from "@/stores/app-store";
import { ghost } from "@/components/ui/buttons";

const PACKS = [10, 25, 50];

interface TopUpSheetProps {
  userId: () => string;
  onClose: () => void;
}

export const TopUpSheet = forwardRef<HTMLDialogElement, TopUpSheetProps>(function TopUpSheet(
  { userId, onClose },
  ref,
) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  useImperativeHandle(ref, () => dlgRef.current as HTMLDialogElement);
  const qc = useQueryClient();
  const showToast = useAppStore((s) => s.showToast);
  const [pending, setPending] = useState<number | null>(null);

  async function pick(answers: number) {
    setPending(answers);
    try {
      const r = await topUp(userId(), answers);
      setAnswersLeft(qc, userId(), r.answersLeft);
      dlgRef.current?.close();
      showToast(answers + " answers added");
    } catch {
      showToast("Top-up failed — try again");
    } finally {
      setPending(null);
    }
  }

  return (
    <dialog
      ref={dlgRef}
      aria-labelledby="topup-title"
      onClose={onClose}
      className="w-[calc(100%-32px)] max-w-[420px] rounded-2xl border border-line bg-panel p-[22px] text-text"
    >
      <h3 id="topup-title" className="m-0 mb-2 text-[17px] font-bold">
        Top up answers
      </h3>
      <p className="my-[6px] text-dim">Pick a pack. Your balance never expires.</p>
      <div className="mb-1 mt-4 flex gap-[10px]">
        {PACKS.map((answers) => (
          <button
            key={answers}
            type="button"
            disabled={pending !== null}
            onClick={() => pick(answers)}
            className="flex flex-1 flex-col gap-[2px] rounded-[13px] border border-line bg-me px-[6px] py-[15px] text-center text-text hover:border-accent"
          >
            <b className="text-[21px]">{answers}</b>
            <span className="text-xs text-dim">answers</span>
          </button>
        ))}
      </div>
      <p className="mb-0 mt-[10px] text-center text-[11px] text-dim">demo: fiat payment simulated</p>
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={ghost} onClick={() => dlgRef.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
});
