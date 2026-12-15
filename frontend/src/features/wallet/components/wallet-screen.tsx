"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { WebCorner } from "@/components/ui/web-bg";
import { createKeys, loadKeys, type WalletKeys } from "@/features/wallet/keys";
import { useWallet } from "@/features/wallet/use-wallet";
import { ClosingPanel, FundPanel, OpeningPanel, ReadyPanel } from "@/features/wallet/components/wallet-panels";
import { shortKey } from "@/features/account/wallet";

/* /wallet — a Fiber node running inside this page, for people who'd rather pay with
   their own Fiber than with rupiah. Optional, testnet only; rupiah packs stay the way
   everyone else buys. The page is served cross-origin isolated (next.config.ts),
   because the node shares memory with its workers. */

const RELOAD_FLAG = "araknet.wallet.isolationReload";

export function WalletScreen() {
  const [isolated, setIsolated] = useState<boolean | null>(null);
  const [keys, setKeys] = useState<WalletKeys | null | undefined>(undefined);

  useEffect(() => {
    if (self.crossOriginIsolated) {
      sessionStorage.removeItem(RELOAD_FLAG);
      setIsolated(true);
      setKeys(loadKeys());
      return;
    }
    // Reached by an in-app hop, which keeps the previous page's headers: load it fresh, once.
    if (!sessionStorage.getItem(RELOAD_FLAG)) {
      sessionStorage.setItem(RELOAD_FLAG, "1");
      location.reload();
      return;
    }
    setIsolated(false);
  }, []);

  return (
    <AppShell title="Fiber wallet">
      <section className="page walletpage">
        <WebCorner />
        <div className="tiny">OPTIONAL · CKB TESTNET · YOUR KEYS</div>
        <h1>
          A Fiber wallet
          <br />
          in <em>this browser.</em>
        </h1>
        <p>
          For people who already use CKB. This page runs a real Fiber node — the same software as Araknet&rsquo;s
          own — so you pay for answers from your own payment channel. Everyone else just buys a pack in rupiah.
        </p>
        {isolated === false && (
          <div className="walletcard">
            <h2>This browser can&rsquo;t run the wallet</h2>
            <p>
              The Fiber node needs a browser feature (cross-origin isolation) that is off here. Recent Chrome,
              Edge, Firefox and Safari support it — try one of those, in a normal window.
            </p>
          </div>
        )}
        {isolated && keys === null && <CreateWallet onCreated={setKeys} />}
        {isolated && keys && <WalletBody keys={keys} />}
      </section>
    </AppShell>
  );
}

function CreateWallet({ onCreated }: { onCreated: (k: WalletKeys) => void }) {
  return (
    <div className="walletcard">
      <h2>Create a wallet here</h2>
      <ul className="walletrules">
        <li>
          <b>Testnet only.</b> It holds CKB testnet coins, which have no money value.
        </li>
        <li>
          <b>Your keys stay in this browser.</b> They are made on this device and never sent to Araknet.
        </li>
        <li>
          <b>Clearing this site&rsquo;s data deletes the wallet.</b> Before that, send your answers back and close
          the channel — the CKB returns to the wallet&rsquo;s address.
        </li>
      </ul>
      <button type="button" className="btn" onClick={() => onCreated(createKeys())}>
        Create a Fiber wallet in this browser
      </button>
    </div>
  );
}

function WalletBody({ keys }: { keys: WalletKeys }) {
  const w = useWallet(keys);

  if (w.phase.kind === "otherTab")
    return (
      <div className="walletcard">
        <h2>The wallet is open in another tab</h2>
        <p>One tab at a time runs it, so its channel state can&rsquo;t split in two. Close the other tab, then reload.</p>
      </div>
    );
  if (w.phase.kind === "error")
    return (
      <div className="walletcard">
        <h2>The wallet didn&rsquo;t start</h2>
        <p>{w.phase.message}</p>
      </div>
    );
  if (w.phase.kind === "loading" || !w.node || !w.chain || !w.araknet)
    return (
      <div className="walletcard">
        <p className="walletwait">
          <span className="st-pulse on" aria-hidden="true" />
          {w.phase.kind === "loading" ? w.phase.step : "Starting"}…
        </p>
      </div>
    );

  const state = w.channel?.state.state_name;
  return (
    <>
      <dl className="walletfacts walletstrip">
        <div>
          <dt>Your node</dt>
          <dd className="mono">{shortKey(w.node.pubkey)}</dd>
        </div>
        <div>
          <dt>Araknet&rsquo;s node</dt>
          <dd>
            <span className={w.connected ? "dotok" : "dotwait"} aria-hidden="true" />
            {w.connected ? "connected" : "connecting…"}
          </dd>
        </div>
      </dl>
      {w.stalled && (
        <p className="walletnote walletstall">
          Lost touch with Araknet&rsquo;s node. Your wallet and channel are saved in this browser.{" "}
          <button type="button" className="smallbtn" onClick={() => window.location.reload()}>
            Reconnect
          </button>
        </p>
      )}
      {!w.channel && <FundPanel wallet={w} />}
      {w.channel && state === "ChannelReady" && <ReadyPanel wallet={w} channel={w.channel} />}
      {w.channel && state !== "ChannelReady" && state === "ShuttingDown" && <ClosingPanel wallet={w} />}
      {w.channel && state !== "ChannelReady" && state !== "ShuttingDown" && (
        <OpeningPanel channel={w.channel} ckbRpcUrl={w.araknet.ckbRpcUrl} />
      )}
    </>
  );
}
