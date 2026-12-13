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
import { answersText } from "@/features/chat/models";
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
const emptyForm = {
  name: "",
  label: "",
  provider: "anthropic",
  model: "",
  baseUrl: "",
  apiKey: "",
  price: "1",
  thinking: false,
  description: "",
  maxAnswerTokens: "",
};
type FormField = Exclude<keyof typeof emptyForm, "thinking">;
const DESCRIPTION_MAX = 120;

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
    (field: FormField) =>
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
      price: String(p.price ?? 1),
      thinking: p.thinking === true,
      description: p.description ?? "",
      maxAnswerTokens: p.maxAnswerTokens ? String(p.maxAnswerTokens) : "",
    });
  }

  /* Checked here first so a typo reads as a sentence, not a server error;
     the server enforces the same rules. */
  async function submitDraft() {
    const price = Number(form.price);
    if (!Number.isInteger(price) || price < 1 || price > 20)
      throw new Error("Price must be a whole number of answers from 1 to 20.");
    const description = form.description.trim();
    if (description.length > DESCRIPTION_MAX)
      throw new Error(`Description must be ${DESCRIPTION_MAX} characters or fewer.`);
    const tokens = form.maxAnswerTokens.trim();
    const maxAnswerTokens = tokens ? Number(tokens) : undefined;
    if (maxAnswerTokens !== undefined && (!Number.isInteger(maxAnswerTokens) || maxAnswerTokens < 1))
      throw new Error("Max answer tokens must be a whole number above 0, or blank.");
    return saveProvider({
      name: form.name.trim(),
      label: form.label,
      provider: form.provider,
      model: form.model,
      baseUrl: form.baseUrl,
      apiKey: form.apiKey,
      enabled: true,
      price,
      thinking: form.thinking,
      description,
      ...(maxAnswerTokens !== undefined ? { maxAnswerTokens } : {}),
    });
  }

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
                      <th>Price</th>
                      <th>Key</th>
                      <th>Status</th>
                      <th> </th>
                    </tr>
                  </thead>
                  <tbody>
                    {roster.data.providers.length === 0 && (
                      <tr>
                        <td colSpan={6} className="muted">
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
                          {p.description && (
                            <span className="adm-desc muted" title={p.description}>
                              {p.description}
                            </span>
                          )}
                        </td>
                        <td>
                          {p.model}
                          <br />
                          <span className="muted">{p.provider}</span>
                        </td>
                        <td>
                          <span className="adm-price">{answersText(p.price ?? 1)}</span>
                          <br />
                          <span className={cn("adm-think", p.thinking && "on")}>
                            {p.thinking ? "thinks first" : "no thinking"}
                          </span>
                        </td>
                        <td>{p.keySet ? p.keyHint : <span className="statusbad">no key</span>}</td>
                        <td>{p.active ? "default" : p.enabled ? "enabled" : "off"}</td>
                        <td className="whitespace-nowrap">
                          {!p.active && (
                            <button
                              type="button"
                              className="smallbtn"
                              disabled={(p.price ?? 1) !== 1}
                              title={(p.price ?? 1) !== 1 ? "The default model must cost 1 answer" : undefined}
                              onClick={() => activate(p.name)}
                            >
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
              <div className="adm-pair">
                <label>
                  Price (answers per reply, 1–20)
                  <input
                    type="number"
                    min={1}
                    max={20}
                    step={1}
                    inputMode="numeric"
                    value={form.price}
                    onChange={set("price")}
                  />
                </label>
                <label>
                  Max answer tokens (blank keeps current)
                  <input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    placeholder="1024"
                    value={form.maxAnswerTokens}
                    onChange={set("maxAnswerTokens")}
                  />
                </label>
              </div>
              <label>
                Description (shown to users)
                <input
                  maxLength={DESCRIPTION_MAX}
                  placeholder="What it is good at, in a few words"
                  autoComplete="off"
                  value={form.description}
                  onChange={set("description")}
                />
                <span className={cn("adm-count", form.description.length >= DESCRIPTION_MAX && "full")}>
                  {form.description.length}/{DESCRIPTION_MAX}
                </span>
              </label>
              <div className="adm-switchrow">
                <span>
                  Thinking
                  <small>Applies to OpenRouter models</small>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.thinking}
                  aria-label="Thinking"
                  className="adm-switch"
                  onClick={() => setForm((f) => ({ ...f, thinking: !f.thinking }))}
                >
                  <i />
                </button>
              </div>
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
