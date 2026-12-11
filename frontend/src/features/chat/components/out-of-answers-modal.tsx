"use client";

import { useRouter } from "next/navigation";

/* Screen 13: the zero-balance state. The question was handed back to the
   composer — nothing was charged. */
export function OutOfAnswersModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  return (
    <div
      className="modalback"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label="Out of answers">
        <div className="tiny">YOU&rsquo;RE OUT OF ANSWERS</div>
        <h2>Keep your curiosity going.</h2>
        <p>Add an answer pack to start asking again. Your question hasn&rsquo;t been charged.</p>
        <button type="button" className="btn" onClick={() => router.push("/packs")}>
          Explore answer packs
        </button>
        <button type="button" className="btn outline" onClick={onClose}>
          Not now
        </button>
      </div>
    </div>
  );
}
