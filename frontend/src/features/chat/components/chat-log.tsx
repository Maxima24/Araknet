"use client";

import { btn } from "@/components/ui/buttons";
import { cn } from "@/utils/cn";

/* One rendered row of the conversation. "thinking" and "retry" occupy the
   same slot an answer will land in, so the swap never moves the layout. */
export type ChatItem =
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "bot"; text: string; refHash?: string; reveal: boolean }
  | { id: number; kind: "thinking" }
  | { id: number; kind: "retry"; question: string; n: number }
  | { id: number; kind: "nudge" }
  | { id: number; kind: "syserr"; text: string };

const bubbleBase =
  "max-w-[85%] max-[460px]:max-w-[94%] rounded-2xl border border-line px-[15px] py-[11px] whitespace-pre-wrap [overflow-wrap:break-word]";
const cardBase =
  "self-start max-w-[85%] max-[460px]:max-w-[94%] my-[10px] flex flex-wrap items-center gap-3 rounded-[14px] border bg-panel px-[15px] py-[11px] text-sm";

interface ChatLogProps {
  items: ChatItem[];
  onRetry: (id: number, question: string, n: number) => void;
  onProof: (hash: string) => void;
  onTopUp: () => void;
  logRef: React.Ref<HTMLDivElement>;
}

export function ChatLog({ items, onRetry, onProof, onTopUp, logRef }: ChatLogProps) {
  return (
    <div ref={logRef} role="log" aria-live="polite">
      {items.map((item) => (
        <ChatRow key={item.id} item={item} onRetry={onRetry} onProof={onProof} onTopUp={onTopUp} />
      ))}
    </div>
  );
}

function ChatRow({
  item,
  onRetry,
  onProof,
  onTopUp,
}: {
  item: ChatItem;
  onRetry: (id: number, question: string, n: number) => void;
  onProof: (hash: string) => void;
  onTopUp: () => void;
}) {
  switch (item.kind) {
    case "user":
      return (
        <div data-id={item.id} className="my-4 flex flex-col items-end">
          <div className={cn(bubbleBase, "rounded-br-[5px] bg-me")}>{item.text}</div>
        </div>
      );
    case "thinking":
      return (
        <div data-id={item.id} className="my-4 flex flex-col items-start">
          <div className={cn(bubbleBase, "rounded-bl-[5px] bg-panel")}>
            <ThinkingDots />
          </div>
        </div>
      );
    case "bot":
      return (
        <div data-id={item.id} className="my-4 flex flex-col items-start">
          <div className={cn(bubbleBase, "rounded-bl-[5px] bg-panel", item.reveal && "reveal")}>
            {item.text}
          </div>
          {item.refHash && (
            /* Wordless check: the consumer sees a quiet tick, nothing more. */
            <button
              type="button"
              title="Verified"
              aria-label="Verified"
              onClick={() => onProof(item.refHash as string)}
              className="mt-1 rounded-[7px] border-0 bg-transparent px-[9px] py-[5px] font-mono text-xs leading-none text-dim hover:bg-me hover:text-text pointer-coarse:p-2.5"
            >
              <span className="text-ok">{"✓"}</span>
            </button>
          )}
        </div>
      );
    case "retry":
      return (
        <div data-id={item.id} className="my-4 flex flex-col items-start">
          <div className={cn(cardBase, "border-bad/40")}>
            <span className="text-dim">That one&rsquo;s on us — you weren&rsquo;t charged. Try again.</span>
            <button type="button" className={btn} onClick={() => onRetry(item.id, item.question, item.n)}>
              Retry
            </button>
          </div>
        </div>
      );
    case "nudge":
      return (
        <div data-id={item.id} className="my-4 flex flex-col items-start">
          <div className={cn(cardBase, "border-line")}>
            <span>You&rsquo;re out of answers.</span>
            <button type="button" className={btn} onClick={onTopUp}>
              Top up
            </button>
          </div>
        </div>
      );
    case "syserr":
      return (
        <div data-id={item.id} className="my-3 text-center text-[13px] text-bad">
          {item.text}
        </div>
      );
  }
}

function ThinkingDots() {
  return (
    <span className="dots" role="img" aria-label="Thinking">
      <i />
      <i />
      <i />
    </span>
  );
}
