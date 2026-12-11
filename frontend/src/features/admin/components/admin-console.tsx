"use client";

import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  activateProvider,
  deleteProvider,
  rosterKey,
  saveProvider,
  testProvider,
  useRoster,
} from "@/features/admin/hooks";
import type { AdminProvider } from "@/lib/data/types";
import { errorMessage } from "@/lib/data/araknet/client";
import { cn } from "@/utils/cn";

/* Operator console: registers any number of LLM providers; users get
   whichever the operator enables. Keys live server-side only — the API
   returns a keyHint, never the key, and this page never renders one. */

interface Status {
  text: string;
  kind: "" | "ok" | "bad";
}

const noStatus: Status = { text: "", kind: "" };
const emptyForm = { name: "", label: "", provider: "anthropic", model: "", baseUrl: "", apiKey: "" };

const inputCls =
  "w-full rounded-lg border border-line bg-field px-3 py-[9px] text-sm text-text focus:border-accent focus:outline-none";
const labelCls = "mb-1 mt-3 block text-xs uppercase tracking-[.8px] text-dim";
const primaryBtn =
  "mt-4 rounded-lg border-0 bg-accent px-4 py-[9px] text-[13px] font-semibold text-white hover:bg-accent-deep";
const ghostBtn =
  "mt-4 rounded-lg border border-line bg-transparent px-4 py-[9px] text-[13px] font-semibold text-text hover:border-dim";
const miniBase = "ml-[6px] mt-0 rounded-lg px-[10px] py-1 text-xs font-semibold pointer-coarse:py-2";

export function AdminConsole() {
  const qc = useQueryClient();
  const tokenRef = useRef<HTMLInputElement>(null);
  const [unlocked, setUnlocked] = useState(false);
  const roster = useRoster(unlocked);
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

  return (
    <div className="grid min-h-dvh items-start justify-items-center px-4 py-12">
      <main className="w-[min(680px,100%)]">
        <h1 className="m-0 mb-1 text-xl font-bold">
          Arak<span className="text-accent">net</span> · operator console
        </h1>
        <p className="m-0 mb-6 text-[13px] text-dim">
          Register any number of LLM providers — users get whichever you enable. Keys live server-side
          only, never in the repo.
        </p>

        <section className="mb-4 rounded-[14px] border border-line bg-panel p-5">
          <label htmlFor="token" className={labelCls}>
            Admin token
          </label>
          <input
            ref={tokenRef}
            id="token"
            type="password"
            placeholder="x-admin-token"
            autoComplete="off"
            className={inputCls}
            onKeyDown={(ev) => ev.key === "Enter" && unlock()}
          />
          <button type="button" className={primaryBtn} onClick={unlock}>
            Unlock
          </button>
          <StatusLine status={authStatus} />
        </section>

        {roster.data && (
          <>
            <section className="mb-4 rounded-[14px] border border-line bg-panel p-5">
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr>
                    <Th>Provider</Th>
                    <Th>Model</Th>
                    <Th>Key</Th>
                    <Th> </Th>
                  </tr>
                </thead>
                <tbody>
                  {roster.data.providers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="border-b border-line p-[6px] py-2 text-dim">
                        No providers yet — add one below.
                      </td>
                    </tr>
                  )}
                  {roster.data.providers.map((p) => (
                    <tr key={p.name}>
                      <Td>
                        <strong>{p.name}</strong>
                        <br />
                        <span
                          className={cn(
                            "rounded-full border px-2 py-[1px] text-[11px]",
                            p.active ? "border-accent text-accent" : "border-line text-dim",
                          )}
                        >
                          {p.active ? "default" : p.enabled ? "enabled" : "off"}
                        </span>
                      </Td>
                      <Td>
                        {p.label}
                        <br />
                        <span className="text-dim">
                          {p.model} · {p.provider}
                        </span>
                      </Td>
                      <Td>{p.keySet ? p.keyHint : <span className="text-bad">no key</span>}</Td>
                      <Td className="whitespace-nowrap">
                        {!p.active && (
                          <button
                            type="button"
                            className={cn(miniBase, "border-0 bg-accent text-white hover:bg-accent-deep")}
                            onClick={() => activate(p.name)}
                          >
                            Make default
                          </button>
                        )}
                        <MiniGhost onClick={() => test(p.name)}>Test</MiniGhost>
                        <MiniGhost onClick={() => edit(p)}>Edit</MiniGhost>
                        <MiniGhost onClick={() => remove(p.name)}>Delete</MiniGhost>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <StatusLine status={rosterStatus} />
            </section>

            <section className="mb-4 rounded-[14px] border border-line bg-panel p-5">
              <strong className="text-sm">{formTitle}</strong>
              <div className="grid grid-cols-2 gap-x-[14px] max-[460px]:grid-cols-1">
                <div>
                  <label htmlFor="name" className={labelCls}>
                    Name (slug)
                  </label>
                  <input
                    id="name"
                    placeholder="deepseek-main"
                    autoComplete="off"
                    className={inputCls}
                    value={form.name}
                    onChange={set("name")}
                  />
                </div>
                <div>
                  <label htmlFor="label" className={labelCls}>
                    Display label (what users see)
                  </label>
                  <input
                    id="label"
                    placeholder="DeepSeek"
                    autoComplete="off"
                    className={inputCls}
                    value={form.label}
                    onChange={set("label")}
                  />
                </div>
                <div>
                  <label htmlFor="driver" className={labelCls}>
                    Driver
                  </label>
                  <select id="driver" className={inputCls} value={form.provider} onChange={set("provider")}>
                    <option value="anthropic">Anthropic (Messages API)</option>
                    <option value="openai">OpenAI-compatible (DeepSeek, Groq, OpenRouter, …)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="model" className={labelCls}>
                    Model id
                  </label>
                  <input
                    id="model"
                    placeholder="claude-haiku-5-5 / deepseek-chat"
                    autoComplete="off"
                    className={inputCls}
                    value={form.model}
                    onChange={set("model")}
                  />
                </div>
              </div>
              <label htmlFor="baseUrl" className={labelCls}>
                Base URL (blank for Anthropic default; e.g. https://api.deepseek.com)
              </label>
              <input
                id="baseUrl"
                autoComplete="off"
                className={inputCls}
                value={form.baseUrl}
                onChange={set("baseUrl")}
              />
              <label htmlFor="apiKey" className={labelCls}>
                API key (blank keeps the stored one)
              </label>
              <input
                id="apiKey"
                type="password"
                placeholder="sk-…"
                autoComplete="off"
                className={inputCls}
                value={form.apiKey}
                onChange={set("apiKey")}
              />
              <button type="button" className={primaryBtn} onClick={saveOnly}>
                Save provider
              </button>
              <button type="button" className={cn(ghostBtn, "ml-2")} disabled={testing} onClick={saveAndTest}>
                Save &amp; test answer
              </button>
              <StatusLine status={formStatus} />
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function StatusLine({ status }: { status: Status }) {
  return (
    <div
      className={cn(
        "mt-3 whitespace-pre-wrap text-[13px]",
        status.kind === "ok" && "text-ok",
        status.kind === "bad" && "text-bad",
      )}
    >
      {status.text}
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="border-b border-line p-[6px] py-2 text-left text-[11.5px] font-semibold uppercase tracking-[.6px] text-dim">
      {children}
    </th>
  );
}

function Td({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <td className={cn("border-b border-line p-[6px] py-2 text-left align-top", className)}>{children}</td>
  );
}

function MiniGhost({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(miniBase, "border border-line bg-transparent text-text hover:border-dim")}
    >
      {children}
    </button>
  );
}
