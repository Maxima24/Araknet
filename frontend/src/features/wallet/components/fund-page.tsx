"use client";

import dynamic from "next/dynamic";
import { AppShell } from "@/components/layout/app-shell";
import { WebCorner } from "@/components/ui/web-bg";

/* /wallet/fund — a normal (not isolated) page, so wallet popups such as JoyID can talk
   back to it. The CCC connector is made of web components, so it renders in the browser only. */
const FundWithWallet = dynamic(() => import("@/features/wallet/components/fund-with-wallet"), {
  ssr: false,
  loading: () => (
    <div className="walletcard">
      <p className="walletwait">
        <span className="st-pulse on" aria-hidden="true" />
        Loading the wallet connector…
      </p>
    </div>
  ),
});

export function FundPage() {
  return (
    <AppShell title="Fund your Fiber wallet">
      <section className="page walletpage">
        <WebCorner />
        <div className="tiny">OPTIONAL · CKB TESTNET</div>
        <h1>
          Fund it from
          <br />
          your <em>CKB wallet.</em>
        </h1>
        <p>
          Connect the CKB wallet you already use and send testnet CKB to the Fiber wallet in this browser. Your
          wallet asks you to confirm — Araknet never holds either key.
        </p>
        <FundWithWallet />
      </section>
    </AppShell>
  );
}
