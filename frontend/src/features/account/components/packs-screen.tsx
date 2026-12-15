"use client";

import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { WebCorner } from "@/components/ui/web-bg";
import { useReveals } from "@/components/ui/motion";
import { PackCards } from "@/features/account/components/pack-cards";
import { OwnFiberRow } from "@/features/account/components/wallet-pay";
import { useBalance } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";

/* Answer packs — the monolith scene, every number live. */
export function PacksScreen() {
  const rootRef = useRef<HTMLElement>(null);
  useReveals(rootRef);
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data, isError } = useBalance(userId);
  const shown = data?.answersLeft ?? (isError ? "—" : "…");

  return (
    <AppShell title="Answer packs">
      <section className="page" ref={rootRef}>
        <WebCorner />
        <div className="tiny">KEEP THINKING</div>
        <h1>
          More room
          <br />
          to <em>explore.</em>
        </h1>
        <p>Stock up, not sign up — a pack is just answers, with no renewal and nothing to cancel.</p>
        <div className="ledgerline mt-8">
          <span>Available answers</span>
          <b className="text-[44px]">{shown}</b>
        </div>
        <PackCards />
        <OwnFiberRow />
      </section>
    </AppShell>
  );
}
