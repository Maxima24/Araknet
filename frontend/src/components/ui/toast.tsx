"use client";

import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

export function Toast() {
  const text = useAppStore((s) => s.toastText);
  const shown = useAppStore((s) => s.toastShown);
  return (
    <div role="status" className={cn("toast", !shown && "gone")}>
      {text}
    </div>
  );
}
