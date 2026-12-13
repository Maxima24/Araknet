"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { answersText } from "@/features/chat/models";
import type { ModelChoice } from "@/lib/data/types";

interface OutOfAnswersModalProps {
  /* answers the chosen model needs, and answers left */
  need: number;
  have: number;
  /* the chosen model's name for people, when there is a roster */
  modelLabel?: string;
  /* a model the balance does cover, if there is one */
  alternative?: ModelChoice | null;
  onSwitch?: (name: string) => void;
  onClose: () => void;
}

/* Screen 13: the balance can't cover the next reply. At zero it's the
   classic out-of-answers state; with a few left it names the price and
   offers the model that fits. Either way the question went back to the
   composer — nothing was charged. */
export function OutOfAnswersModal({ need, have, modelLabel, alternative, onSwitch, onClose }: OutOfAnswersModalProps) {
  const router = useRouter();
  const empty = have <= 0;

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="modalback"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={empty ? "Out of answers" : "Not enough answers"}>
        <div className="tiny">{empty ? <>YOU&rsquo;RE OUT OF ANSWERS</> : "A FEW ANSWERS SHORT"}</div>
        <h2>Keep your curiosity going.</h2>
        {empty ? (
          <p>Add an answer pack to start asking again. Your question hasn&rsquo;t been charged.</p>
        ) : (
          <p>
            {modelLabel ?? "This model"} uses {answersText(need)} — you have {have}.{" "}
            {alternative ? `Switch to ${alternative.label} or top up.` : "Top up to ask it."} Your question
            hasn&rsquo;t been charged.
          </p>
        )}
        <button type="button" className="btn" onClick={() => router.push("/packs")}>
          {empty ? "Explore answer packs" : "Top up answers"}
        </button>
        {!empty && alternative && onSwitch && (
          <button type="button" className="btn outline" onClick={() => onSwitch(alternative.name)}>
            Switch to {alternative.label} · {answersText(alternative.price)}
          </button>
        )}
        <button type="button" className="btn outline" onClick={onClose}>
          Not now
        </button>
      </div>
    </div>
  );
}
