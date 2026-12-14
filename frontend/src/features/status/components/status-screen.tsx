"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SpiderMark } from "@/components/ui/spider-mark";
import { Toast } from "@/components/ui/toast";
import { Cobweb } from "@/components/ui/web-bg";
import { STATUS_POLL_MS, useStatus } from "@/features/status/hooks";
import type { NodeRole, NodeStatus, OutsideReseller, StatusResponse } from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

/* The public status page: the three Fiber nodes behind every answer, whether
   the books balance, and how fast the latest answers settled. Read-only —
   everything here comes from GET /api/status, nothing from the operator. */

const ROLES: Record<NodeRole, { title: string; job: string }> = {
  paymaster: { title: "Paymaster", job: "pays for answers" },
  service: { title: "Service", job: "sells the answer" },
  reseller: { title: "Reseller", job: "earns per answer" },
};
const ORDER: NodeRole[] = ["paymaster", "service", "reseller"];

function ago(ms: number, now: number): string {
  const s = Math.max(0, Math.round((now - ms) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

const shortKey = (k: string) => (k.length > 18 ? `${k.slice(0, 8)}…${k.slice(-6)}` : k);

/* a clock for the "… ago" labels, ticking once a second */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function StatusScreen() {
  const { data, isError, isLoading } = useStatus();
  const now = useNow();
  const nodes = ORDER.map((role) => data?.nodes.find((n) => n.role === role));
  const allUp = Boolean(data) && nodes.every((n) => n?.online);

  return (
    <main className="statuspage">
      <nav className="st-nav">
        <Link className="brand" href="/">
          <SpiderMark />
          <span>Araknet</span>
        </Link>
        <div className="st-navlinks">
          <Link href="/receipts" className="muted">
            Proof &amp; receipts
          </Link>
          <Link className="btn outline" href="/chat">
            Open Araknet ↗
          </Link>
        </div>
      </nav>
      <Cobweb corner="tr" variant={1} />

      <section className="st-body">
        <div className="tiny">LIVE STATUS</div>
        <h1>
          {!data ? (
            isError ? (
              <>
                Status is <em>out of reach.</em>
              </>
            ) : (
              <>
                Reading the <em>web…</em>
              </>
            )
          ) : allUp ? (
            <>
              The web is <em>holding.</em>
            </>
          ) : (
            <>
              A thread is <em>down.</em>
            </>
          )}
        </h1>
        <p className="st-lede">
          Every answer moves across three Fiber nodes. This page reads them live, every{" "}
          {STATUS_POLL_MS / 1000} seconds.
        </p>

        <div className="st-nodes">
          <svg className="st-silk" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
            <path d="M16 20 C 26 8, 40 8, 50 20 S 74 32, 84 20" vectorEffect="non-scaling-stroke" />
          </svg>
          {ORDER.map((role, i) => (
            <NodeCard key={role} role={role} node={nodes[i]} loading={isLoading} />
          ))}
        </div>

        <div className="st-grid">
          <BooksCard data={data} loading={isLoading} />
          <SettleCard data={data} now={now} loading={isLoading} />
        </div>

        {Boolean(data?.outsideResellers?.length) && <OutsideResellersCard resellers={data?.outsideResellers ?? []} />}

        <p className="st-updated" role="status">
          <span className={cn("st-pulse", data && !isError && "on")} aria-hidden="true" />
          {data
            ? `Updated ${ago(data.checkedAt, now)}${isError ? " — can't reach Araknet right now, retrying" : ""}`
            : isError
              ? "Can't reach Araknet right now — retrying."
              : "Checking…"}
        </p>
      </section>
      <Toast />
    </main>
  );
}

function NodeCard({ role, node, loading }: { role: NodeRole; node?: NodeStatus; loading: boolean }) {
  const { title, job } = ROLES[role];
  const showToast = useAppStore((s) => s.showToast);
  const state = !node ? (loading ? "wait" : "unknown") : node.online ? "up" : "down";
  return (
    <article className={cn("st-node", state)}>
      <div className="st-node-head">
        <h2>{title}</h2>
        <span className="st-dot" aria-hidden="true" />
      </div>
      <p className="st-job">{job}</p>
      <dl>
        <div>
          <dt>State</dt>
          <dd>{state === "up" ? "Online" : state === "down" ? "Offline" : state === "wait" ? "…" : "Unknown"}</dd>
        </div>
        <div>
          <dt>Channels ready</dt>
          <dd>{node ? node.channelsReady : "…"}</dd>
        </div>
        {node?.outsideChannels !== undefined && (
          <div>
            <dt>To outside nodes</dt>
            <dd>{node.outsideChannels}</dd>
          </div>
        )}
        <div>
          <dt>Name</dt>
          <dd>{node?.name ?? "—"}</dd>
        </div>
        <div>
          <dt>Node key</dt>
          <dd>
            {node?.pubkey ? (
              <button
                type="button"
                className="st-key mono"
                title={node.pubkey}
                aria-label={`Copy ${title} node key`}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(node.pubkey ?? "");
                    showToast("Copied.");
                  } catch {
                    showToast("Clipboard unavailable.");
                  }
                }}
              >
                {shortKey(node.pubkey)}
              </button>
            ) : (
              "—"
            )}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function BooksCard({ data, loading }: { data?: StatusResponse; loading: boolean }) {
  const b = data?.booksBalanced;
  const label = !data ? (loading ? "Checking…" : "Unknown") : b === true ? "Balanced" : b === false ? "Not balanced" : "Can't check right now";
  return (
    <div className="panel st-card">
      <h3 className="serif">Books</h3>
      <div className={cn("seal", b === true && "ok", b === false && "bad", (b === null || !data) && "unknown")}>
        <div>
          <span className="tick" aria-hidden="true">
            {b === true ? "✔" : b === false ? "✘" : "…"}
          </span>
          <span className="big">{label}</span>
        </div>
      </div>
      <p className="st-note">
        {b === null
          ? "A node isn't answering, so the books can't be compared with it right now."
          : "Araknet's own ledger, compared with the balances the nodes themselves report."}
      </p>
    </div>
  );
}

function SettleCard({ data, now, loading }: { data?: StatusResponse; now: number; loading: boolean }) {
  const a = data?.answers;
  const wait = loading ? "…" : "—";
  return (
    <div className="panel st-card">
      <h3 className="serif">Answers</h3>
      <div className="ledger">
        <div className="ledgerline">
          <span>Last payment</span>
          <b>
            {a?.lastSettleMs != null ? `${a.lastSettleMs} ms` : wait}
            {a?.lastSettledAt != null && <small className="st-ago">{ago(a.lastSettledAt, now)}</small>}
          </b>
        </div>
        <div className="ledgerline">
          <span>Median{a?.sample ? `, last ${a.sample}` : ""}</span>
          <b>{a?.medianSettleMs != null ? `${a.medianSettleMs} ms` : wait}</b>
        </div>
        <div className="ledgerline">
          <span>Answers settled</span>
          <b>{a ? a.settled.toLocaleString("en-US") : wait}</b>
        </div>
      </div>
      {a && a.settled === 0 && <p className="st-note">No answers have settled yet.</p>}
    </div>
  );
}

/* Resellers who run their own node, outside the team: each answer they sold
   pays them 10% straight to that node. Name and node key only — never where
   their node lives. */
function OutsideResellersCard({ resellers }: { resellers: OutsideReseller[] }) {
  const showToast = useAppStore((s) => s.showToast);
  return (
    <div className="panel st-card st-outside">
      <h3 className="serif">Outside resellers</h3>
      <p className="st-note">
        Shops that run their own Fiber node. Their 10% of every answer they sold goes straight to it.
      </p>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              <th>reseller</th>
              <th>node key</th>
              <th>connected</th>
              <th>channel</th>
            </tr>
          </thead>
          <tbody>
            {resellers.map((r) => (
              <tr key={r.pubkey}>
                <td>{r.name}</td>
                <td>
                  <button
                    type="button"
                    className="st-key mono"
                    title={r.pubkey}
                    aria-label={`Copy ${r.name}'s node key`}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(r.pubkey);
                        showToast("Copied.");
                      } catch {
                        showToast("Clipboard unavailable.");
                      }
                    }}
                  >
                    {shortKey(r.pubkey)}
                  </button>
                </td>
                <td className={r.online ? "status" : "statusbad"}>{r.online ? "Online" : "Not connected"}</td>
                <td className={r.channelReady ? "status" : "muted"}>{r.channelReady ? "Ready" : "Not yet"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
