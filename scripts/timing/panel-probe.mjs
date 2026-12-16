// Which links open inside Araknet's side panel, decided the way the panel decides:
// the page's own embed and Office rules first (frontend/src/features/viewer/embeds.ts),
// then the hosted reader (/api/reader) and the panel's fallbacks (web-view.tsx).
// Usage: node scripts/timing/panel-probe.mjs <links.tsv> [site]   (lines: name<TAB>url)
// It can't see inside a player or the Office viewer: those rows only say the panel hands the
// link to them. Whether they then show anything is checked in a browser (panel-shots.mjs); on
// Dec 16 that found the Office viewer blank until its frame allowed forms.
import { readFileSync } from "node:fs";
import { embedFor, OFFICE_FILE } from "../../frontend/src/features/viewer/embeds.ts";

const [file, site = "https://51-21-195-212.sslip.io"] = process.argv.slice(2);
const rows = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
const FRAMES_AS_IS = /^text\/|^application\/(xhtml\+xml|xml|json)$|\+(xml|json)$/;

async function probe([name, url]) {
  const embed = embedFor(url, "51-21-195-212.sslip.io");
  if (embed) return [name, "OPENS", 0, `${embed.title} player`];
  if (OFFICE_FILE.test(new URL(url).pathname)) return [name, "OPENS", 0, "Office viewer (by its name)"];
  const t = Date.now();
  let res, d;
  try {
    res = await fetch(`${site}/api/reader?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(60_000) });
    d = await res.json().catch(() => ({}));
  } catch (e) {
    return [name, "PROBE-ERR", (Date.now() - t) / 1000, String(e.message).slice(0, 60)];
  }
  const s = (Date.now() - t) / 1000;
  if (res.ok) {
    const how = d.kind === "text" ? `text (${d.format})` : d.kind === "article" && d.archived ? `article, Internet Archive copy of ${d.archived.at.slice(0, 10)}` : d.kind;
    return [name, "OPENS", s, how + (d.framable ? " +live" : "")];
  }
  const e = d.error ?? {};
  const type = e.contentType ?? "";
  if (/^(image|video|audio)\//.test(type)) return [name, "OPENS", s, `${type} shown by the browser`];
  if (e.framable && (!type || FRAMES_AS_IS.test(type))) return [name, "OPENS", s, `${type} framed as is`];
  if (e.preview) return [name, "CARD", s, `card: "${e.preview.title.slice(0, 40)}" + open in a new tab`];
  if (e.archived) {
    // the page says "turned away, getting the Internet Archive's copy" at once, then asks for it
    const a = await fetch(`${site}/api/reader/archive?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(60_000) })
      .then(async (r) => (r.ok ? r.json() : null)).catch(() => null);
    const total = (Date.now() - t) / 1000;
    if (a?.kind === "article")
      return [name, "OPENS", total, `article, Internet Archive copy of ${a.archived.at.slice(0, 10)} (said so after ${s.toFixed(1)} s)`];
  }
  return [name, "FAILS", s, `${res.status} ${String(e.message ?? "").slice(0, 50)} | ${type} framable=${e.framable}`];
}

const out = [];
for (let i = 0; i < rows.length; i += 6) out.push(...(await Promise.all(rows.slice(i, i + 6).map(probe))));
for (const [name, v, s, how] of out) console.log(`${name.padEnd(14)} ${v.padEnd(9)} ${s.toFixed(1).padStart(5)}s  ${how}`);
const n = (v) => out.filter((r) => r[1] === v).length;
console.log(`opens in the panel: ${n("OPENS")} of ${out.length} · a card with one click to its tab: ${n("CARD")} · fails: ${n("FAILS")}`);
