"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useBalance } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";

/* The answers-left pill from the prototype top bar — real balance only. */
export function BalancePill() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data, isError } = useBalance(userId);
  const n = data?.answersLeft ?? null;
  const shown = n ?? (isError ? "—" : "…");
  return (
    <div className="balance">
      <span className="glyph">{"▱"}</span>
      <span>
        <b>{shown}</b> answers left
      </span>
      <button type="button" className="add" aria-label="Add answers" onClick={() => router.push("/packs")}>
        +
      </button>
    </div>
  );
}
