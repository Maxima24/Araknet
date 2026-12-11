"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Database } from "lucide-react";
import { useBalance } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";

/* The glass answers-left pill from the reference top bar — real balance only. */
export function BalancePill() {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data, isError } = useBalance(userId);
  const n = data?.answersLeft ?? null;
  const shown = n ?? (isError ? "—" : "…");
  return (
    <div className="balance">
      <span className="glyph">
        <Database />
      </span>
      <span>
        {/* key remount pops the numeral exactly when the real balance changes */}
        <b key={String(shown)} className="numpop">
          {shown}
        </b>{" "}
        answers left
      </span>
      <button type="button" className="add" aria-label="Add answers" onClick={() => router.push("/packs")}>
        +
      </button>
    </div>
  );
}
