"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { SpiderMark } from "@/components/ui/spider-mark";
import {
  activateProvider,
  deleteProvider,
  rosterKey,
  saveProvider,
  testProvider,
  useHealth,
  useRoster,
} from "@/features/admin/hooks";
import { useProofData } from "@/features/proof/hooks";
import { getUserId } from "@/features/chat/session";
import type { AdminProvider } from "@/lib/data/types";
import { errorMessage } from "@/lib/data/araknet/client";
import { cn } from "@/utils/cn";

/* Screen 12, kept real: the roster manager wired to the admin API, node
   health from GET /api/health, reconciliation from GET /api/reconcile.
   Keys live server-side only — the API returns a keyHint, never the key,
   and this page never renders one. */

interface Status {
  text: string;
  kind: "" | "ok" | "bad";
}

const noStatus: Status = { text: "", kind: "" };
const emptyForm = { name: "", label: "", provider: "anthropic", model: "", baseUrl: "", apiKey: "" };

function StatusLine({ status }: { status: Status }) {
  return (
    <div
      className={cn(
        "mt-3 whitespace-pre-wrap text-[13px]",
        status.kind === "ok" && "status",
        status.kind === "bad" && "statusbad",
      )}
    >
      {status.text}
    </div>
  );
}

export function AdminConsole() {
  const qc = useQueryClient();
  const tokenRef = useRef<HTMLInputElement>(null);
  const [unlocked, setUnlocked] = useState(false);
  const roster = useRoster(unlocked);
  const health = useHealth();
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const proof = useProofData(userId);
  const [authStatus, setAuthStatus] = useState<Status>(noStatus);
  const [rosterStatus, setRosterStatus] = useState<Status>(noStatus);
  const [formStatus, setFormStatus] = useState<Status>(noStatus);
  const [form, setForm] = useState(emptyForm);
  const [formTitle, setFormTitle] = useState("Add a provider");
  const [testing, setTesting] = useState(false);

  const set =
    (field: keyof typeof emptyForm) =>
    (ev: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [field]: ev.target.value }));

  async function unlock() {
    sessionStorage.setItem("adminToken", tokenRef.current?.value.trim() ?? "");
    setUnlocked(true);
    const res = await roster.refetch();
    setAuthStatus(res.error ? { text: errorMessage(res.error), kind: "bad" } : noStatus);
  }

  const refresh = () => qc.invalidateQueries({ queryKey: rosterKey });

  async function activate(name: string) {
    try {
      await activateProvider(name);
      await refresh();
    } catch (e) {
      setRosterStatus({ text: errorMessage(e), kind: "bad" });
    }
  }

  async function remove(name: string) {
    if (!confirm(`Delete provider "${name}"?`)) return;
    try {
      await deleteProvider(name);
      await refresh();
    } catch (e) {
      setRosterStatus({ text: errorMessage(e), kind: "bad" });
    }
  }

  async function test(name: string) {
    setRosterStatus({ text: `Testing ${name}…`, kind: "" });
    try {
      const t = await testProvider(name);
      setRosterStatus({ text: `${name}: live answer in ${t.ms} ms — “${t.sample}”`, kind: "ok" });
    } catch (e) {
      setRosterStatus({ text: errorMessage(e), kind: "bad" });
    }
  }

  function edit(p: AdminProvider) {
    setFormTitle(`Edit "${p.name}"`);
    setForm({
      name: p.name,
      label: p.label,
      provider: p.provider,
      model: p.model,
      baseUrl: p.baseUrl || "",
      apiKey: "",
    });
  }

  const submitDraft = () => saveProvider({ ...form, name: form.name.trim(), enabled: true });

  async function saveOnly() {
    try {
      await submitDraft();
      setForm((f) => ({ ...f, apiKey: "" }));
      setFormStatus({ text: "Saved.", kind: "ok" });
      await refresh();
    } catch (e) {
      setFormStatus({ text: errorMessage(e), kind: "bad" });
    }
  }

  async function saveAndTest() {
    setTesting(true);
    setFormStatus({ text: "Saving, then asking the model…", kind: "" });
    try {
      const p = await submitDraft();
      setForm((f) => ({ ...f, apiKey: "" }));
      await refresh();
      const t = await testProvider(p.name);
      setFormStatus({ text: `Live answer in ${t.ms} ms: “${t.sample}”`, kind: "ok" });
    } catch (e) {
      setFormStatus({ text: errorMessage(e), kind: "bad" });
    } finally {
      setTesting(false);
    }
  }

  const recon = proof.data?.recon;
  const nodes = health.data?.nodes;
  const nodeState = (up: boolean | undefined) =>
    health.isLoading ? "…" : up ? "Connected" : up === false ? "Offline" : "Unreachable";

  return (
    <>
      <header className="adminhead">
        <Link className="brand" href="/">
          <SpiderMark />
          <span>Araknet</span>
        </Link>
        <span className="tiny">OPERATOR CONSOLE</span>
        <Link href="/">Exit ↗</Link>
      </header>
      <main className="admin">
        <div className="tiny">Restricted access</div>
        <h1>
          Control <em>room.</em>
        </h1>
        <p className="muted">
          Token-locked operator console. Node health and reconciliation are live; provider changes need
          the admin token.
        </p>

        <div className="instruments">
          {(["paymaster", "service", "reseller"] as const).map((n) => (
            <div className="instrument" key={n}>
              {/* the pulse reflects the live /api/health reading, nothing else */}
              {!health.isLoading && <span className={cn("pulse", nodes?.[n] ? "ok" : "bad")} />}
              <span className="iname">{n} node</span>
              <div className={cn("istate", nodes?.[n] ? "status" : "statusbad")}>
                {nodeState(nodes?.[n])}
              </div>
            </div>
          ))}
        </div>

        <div className="panel">
          <h3>Operator access</h3>
          <label>
            Admin token
            <input
              ref={tokenRef}
              type="password"
              placeholder="x-admin-token"
              autoComplete="off"
              onKeyDown={(ev) => ev.key === "Enter" && unlock()}
            />
          </label>
          <button type="button" className="btn" onClick={unlock}>
            Unlock
          </button>
          <StatusLine status={authStatus} />
        </div>

        {roster.data && (
          <div className="split">
            <div className="panel">
              <h3>LLM providers</h3>
              <p className="muted">Users get whichever providers you enable.</p>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Provider</th>
                      <th>Model</th>
                      <th>Key</th>
                      <th>Status</th>
                      <th> </th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.data.providers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="muted">
                          No providers yet — add one in the form.
                        </td>
                      </tr>
                    )}
                    {roster.data.providers.map((p) => (
                      <tr key={p.name}>
                        <td>
                          <strong>{p.name}</strong>
                          <br />
                          <span className="muted">{p.label}</span>
                        </td>
                        <td>
                          {p.model}
                          <br />
                          <span className="muted">{p.provider}</span>
                        </td>
                        <td>{p.keySet ? p.keyHint : <span className="statusbad">no key</span>}</td>
                        <td>{p.active ? "default" : p.enabled ? "enabled" : "off"}</td>
                        <td className="whitespace-nowrap">
                          {!p.active && (
                            <button type="button" className="smallbtn" onClick={() => activate(p.name)}>
                              Make default
                            </button>
                          )}{" "}
                          <button type="button" className="smallbtn" onClick={() => test(p.name)}>
                            Test
                          </button>{" "}
                          <button type="button" className="smallbtn" onClick={() => edit(p)}>
                            Edit
                          </button>{" "}
                          <button type="button" className="smallbtn" onClick={() => remove(p.name)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <StatusLine status={rosterStatus} />
            </div>

            <div className="panel">
              <h3>{formTitle}</h3>
              <label>
                Name (slug)
                <input placeholder="deepseek-main" autoComplete="off" value={form.name} onChange={set("name")} />
              </label>
              <label>
                Display label (what users see)
                <input placeholder="DeepSeek" autoComplete="off" value={form.label} onChange={set("label")} />
              </label>
              <label>
                Driver
                <select value={form.provider} onChange={set("provider")}>
                  <option value="anthropic">Anthropic (Messages API)</option>
                  <option value="openai">OpenAI-compatible (DeepSeek, Groq, OpenRouter, …)</option>
                </select>
              </label>
              <label>
                Model id
                <input
                  placeholder="claude-haiku-5-5 / deepseek-chat"
                  autoComplete="off"
                  value={form.model}
                  onChange={set("model")}
                />
              </label>
              <label>
                Base URL (blank for Anthropic default; e.g. https://api.deepseek.com)
                <input autoComplete="off" value={form.baseUrl} onChange={set("baseUrl")} />
              </label>
              <label>
                API key (blank keeps the stored one)
                <input
                  type="password"
                  placeholder="sk-…"
                  autoComplete="off"
                  value={form.apiKey}
                  onChange={set("apiKey")}
                />
              </label>
              <button type="button" className="btn" onClick={saveOnly}>
                Save provider
              </button>{" "}
              <button type="button" className="btn outline" disabled={testing} onClick={saveAndTest}>
                Save &amp; test answer
              </button>
              <StatusLine status={formStatus} />
            </div>
          </div>
        )}

        <div className="panel tablewrap">
          <h3>Reconciliation &amp; commissions</h3>
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Ledger vs. measured channel balance</td>
                <td className={recon ? (recon.balanced ? "status" : "statusbad") : undefined}>
                  {recon ? (recon.balanced ? "BALANCED ✔" : "NOT BALANCED ✘") : "…"}
                </td>
              </tr>
              <tr>
                <td>Channel deltas (paymaster / service / reseller)</td>
                <td>
                  {recon?.channelDeltas
                    ? `${recon.channelDeltas.paymaster} / ${recon.channelDeltas.service} / ${recon.channelDeltas.reseller}`
                    : "unavailable"}
                </td>
              </tr>
              <tr>
                <td>Reseller commission</td>
                <td>10% per answer (specified)</td>
              </tr>
              <tr>
                <td>Refund settlements</td>
                <td>{recon ? `${recon.refunds} shannons` : "…"}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </main>
    </>
  );
}
