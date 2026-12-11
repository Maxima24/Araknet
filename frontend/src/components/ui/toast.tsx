"use client";

import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

export function Toast() {
  const text = useAppStore((s) => s.toastText);
  const shown = useAppStore((s) => s.toastShown);
  return (
    <div
      role="status"
      className={cn(
        "pointer-events-none fixed bottom-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-line bg-me px-4 py-2 text-[13px] text-text transition-[opacity,transform] duration-[180ms]",
        shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
      )}
    >
      {text}
    </div>
  );
}
