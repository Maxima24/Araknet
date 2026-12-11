"use client";

import { useBalance } from "@/features/account/hooks";
import { cn } from "@/utils/cn";

export function BalancePill({ userId }: { userId: string }) {
  const { data, isError } = useBalance(userId);
  const n = data?.answersLeft ?? null;
  const shown = n ?? (isError ? "—" : "…");
  return (
    <span
      title="Answers left"
      className={cn(
        "whitespace-nowrap rounded-full border bg-panel px-[13px] py-[5px] text-[13px] text-dim",
        n === 0 ? "border-accent" : "border-line",
      )}
    >
      <b className="text-sm text-accent">{shown}</b>
      <span className="max-[460px]:hidden"> answers</span> left
    </span>
  );
}
