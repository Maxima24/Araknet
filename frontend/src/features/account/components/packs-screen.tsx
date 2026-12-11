"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { PackCards } from "@/features/account/components/pack-cards";
import { useBalance } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";

/* Screen 05 — answer packs. */
export function PacksScreen() {
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data, isError } = useBalance(userId);
  const shown = data?.answersLeft ?? (isError ? "—" : "…");

  return (
    <AppShell title="Answer packs">
      <section className="page">
        <div className="tiny">KEEP THINKING</div>
        <h1>
          More room
          <br />
          to <em>explore.</em>
        </h1>
        <p>Choose an answer pack. No monthly subscriptions or account tiers.</p>
        <div className="panel">
          <span className="muted">Available answers</span>
          <div className="serif text-[55px]">{shown}</div>
        </div>
        <PackCards />
        <p className="mt-5 text-[12px]">demo: fiat payment simulated</p>
      </section>
    </AppShell>
  );
}
