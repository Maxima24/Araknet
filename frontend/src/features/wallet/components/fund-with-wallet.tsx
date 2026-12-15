"use client";

import { useEffect, useState } from "react";
import { ccc } from "@ckb-ccc/connector-react";
import { EXPLORER_TX, ckb, walletChain } from "@/features/wallet/chain";
import { loadKeys } from "@/features/wallet/keys";
import { errorMessage } from "@/lib/data/araknet/client";

/* Connect JoyID, MetaMask, UniSat, OKX… through CCC (CKB's wallet connector), then send
   testnet CKB to the browser wallet's address. Testnet only: the connector is given
   no other network. */

const MIN_CELL_CKB = 61; // the smallest output CKB allows

export default function FundWithWallet() {
  const [client] = useState(() => new ccc.ClientPublicTestnet());
  return (
    <ccc.Provider defaultClient={client} clientOptions={[{ client, name: "CKB Testnet" }]} name="Araknet">
      <Funder />
    </ccc.Provider>
  );
}

function Funder() {
  const { open, wallet, disconnect } = ccc.useCcc();
  const signer = ccc.useSigner();
  const [target, setTarget] = useState<string | null | undefined>(undefined);
  const [from, setFrom] = useState("");
  const [fromBalance, setFromBalance] = useState<bigint | null>(null);
  const [amount, setAmount] = useState("200");
  const [sending, setSending] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [failure, setFailure] = useState<string | null>(null);

  /* where the CKB goes: the Fiber wallet made on /wallet, read from this browser */
  useEffect(() => {
    const keys = loadKeys();
    if (!keys) return setTarget(null);
    walletChain(keys.ckbKey)
      .then((c) => setTarget(c.address))
      .catch(() => setTarget(null));
  }, []);

  useEffect(() => {
    setFrom("");
    setFromBalance(null);
    if (!signer) return;
    signer.getRecommendedAddress().then(setFrom).catch(() => {});
    signer
      .getBalance()
      .then((b) => setFromBalance(BigInt(b)))
      .catch(() => {});
  }, [signer]);

  if (target === undefined) return null;
  if (target === null)
    return (
      <div className="walletcard">
        <h2>Create the browser wallet first</h2>
        <p>There&rsquo;s no Fiber wallet in this browser yet. Make one, then come back here to fund it.</p>
        <a className="btn" href="/wallet">
          Go to the wallet →
        </a>
      </div>
    );

  const n = Number(amount);
  const valid = Number.isFinite(n) && n >= MIN_CELL_CKB;

  async function send() {
    if (!signer || !valid || !target) return;
    setSending(true);
    setFailure(null);
    try {
      const { script: lock } = await ccc.Address.fromString(target, signer.client);
      const tx = ccc.Transaction.from({ outputs: [{ lock, capacity: ccc.fixedPointFrom(amount) }] });
      await tx.completeInputsByCapacity(signer);
      await tx.completeFeeBy(signer);
      setTxHash(await signer.sendTransaction(tx));
    } catch (e) {
      console.debug("fund", e);
      setFailure(`Nothing was sent: ${errorMessage(e)}`);
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <div className="walletcard">
        <h2>To your browser wallet</h2>
        <p className="mono walletaddr">{target}</p>
      </div>

      <div className="walletcard">
        <h2>{wallet ? `From ${wallet.name}` : "From your CKB wallet"}</h2>
        {!signer ? (
          <>
            <p>JoyID, MetaMask, UniSat, OKX and other wallets that work with CKB. It must be on testnet.</p>
            <button type="button" className="btn" onClick={() => open()}>
              Connect a wallet
            </button>
          </>
        ) : (
          <>
            <dl className="walletfacts">
              <div>
                <dt>Address</dt>
                <dd className="mono">{from ? `${from.slice(0, 14)}…${from.slice(-8)}` : "…"}</dd>
              </div>
              <div>
                <dt>Balance</dt>
                <dd>{fromBalance === null ? "reading…" : ckb(fromBalance)}</dd>
              </div>
            </dl>
            {!txHash && (
              <div className="payoutcount walletcustom">
                <label htmlFor="fund-amount">CKB</label>
                <input
                  id="fund-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
                />
                <button type="button" className="btn" disabled={sending || !valid} onClick={send}>
                  {sending ? "Confirm in your wallet…" : `Send ${valid ? amount : ""} CKB`}
                </button>
              </div>
            )}
            {!valid && !txHash && <p className="walletnote">At least {MIN_CELL_CKB} CKB — 200 is enough for a channel.</p>}
            <button type="button" className="walletswitch" onClick={() => disconnect()}>
              Use a different wallet
            </button>
          </>
        )}
        {failure && <p className="walleterror">{failure}</p>}
      </div>

      {txHash && (
        <div className="walletcard">
          <h2>Sent</h2>
          <p>
            It reaches the browser wallet once CKB testnet confirms it, usually within a minute.{" "}
            <a className="walletlink" href={EXPLORER_TX + txHash} target="_blank" rel="noopener noreferrer">
              See the transaction ↗
            </a>
          </p>
          <a className="btn" href="/wallet">
            Back to the wallet →
          </a>
        </div>
      )}
    </>
  );
}
