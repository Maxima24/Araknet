// What Araknet's side panel shows for popular sites, judged by what the person would see.
// Usage: node scripts/timing/site-survey.mjs <links.tsv> [site]   (lines: group<TAB>name<TAB>url)
// Gentle on the hosted reader (it allows 120 reads a minute for everyone): 4 links at a time.
//   PLAYER   the site's own player (decided from the address, frontend/src/features/viewer/embeds.ts)
//   LIVE     the reader read it and the site lets itself be shown in a frame: the live site
//   READER   the reader's article (the site refuses frames), with real text
//   THIN     the reader's article holds almost nothing (a page built by scripts, or only a menu)
//   LIST     a list: from the site's open feed (YouTube, Devpost, Medium), or a page of links as its headlines
//   ARCHIVE  turned away; the Internet Archive's copy, with real text or as its headlines
//   CARD     the site's own card, one click to its tab
//   TRY-LIVE turned away, no usable copy, but the site doesn't forbid frames: the live site in
//            the person's own browser (which may still show the site's own check)
//   DEAD     turned away and no usable copy: "open in a new tab"
import { readFileSync } from "node:fs";
import { embedFor } from "../../frontend/src/features/viewer/embeds.ts";

const [file, site = "https://51-21-195-212.sslip.io"] = process.argv.slice(2);
const rows = readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => l.split("\t"));
const words = (html) => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ").trim();
function textOf(article) {
  const all = words(article.contentHtml).length;
  let linked = 0;
  for (const m of String(article.contentHtml ?? "").matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) linked += words(m[1]).length;
  return { chars: all, menu: all < 3000 && linked > all * 0.6 };
}
const get = (path) =>
  fetch(`${site}${path}`, { signal: AbortSignal.timeout(60_000) }).then(async (r) => ({ ok: r.ok, status: r.status, d: await r.json().catch(() => ({})) }));

async function survey([group, name, url]) {
  const embed = embedFor(url, new URL(site).host);
  if (embed) return { group, name, url, v: "PLAYER", s: 0, how: `${embed.title}` };
  const t = Date.now();
  let r;
  try {
    r = await get(`/api/reader?url=${encodeURIComponent(url)}`);
  } catch (e) {
    return { group, name, url, v: "PROBE-ERR", s: (Date.now() - t) / 1000, how: String(e.message).slice(0, 60) };
  }
  const s = (Date.now() - t) / 1000;
  const d = r.d;
  if (r.ok) {
    if (d.kind === "listing" || d.kind === "videos") return { group, name, url, v: "LIST", s, how: `${d.kind}: ${(d.items ?? d.videos).length}` };
    if (d.kind !== "article") return { group, name, url, v: "READER", s, how: d.kind };
    const { chars, menu } = textOf(d);
    if (d.framable) return { group, name, url, v: "LIVE", s, how: `live site (reader: ${chars} chars${menu ? ", menu" : ""})` };
    return { group, name, url, v: chars < 600 || menu ? "THIN" : "READER", s, how: `${chars} chars${menu ? ", mostly links" : ""}` };
  }
  const e = d.error ?? {};
  const type = e.contentType ?? "";
  if (/^(image|video|audio)\//.test(type)) return { group, name, url, v: "LIVE", s, how: `${type} shown by the browser` };
  if (e.framable && (!type || /^text\/|^application\/(xhtml\+xml|xml|json)$|\+(xml|json)$/.test(type)))
    return { group, name, url, v: "LIVE", s, how: `framed as is (reader got ${e.siteStatus ?? r.status})` };
  if (e.preview) return { group, name, url, v: "CARD", s, how: `card "${String(e.preview.title).slice(0, 40)}"` };
  const why = `${e.siteStatus ?? r.status}${e.message ? ` ${String(e.message).slice(0, 40)}` : ""}`;
  const end = (s2, how) => ({ group, name, url, v: e.siteStatus && e.framable !== false ? "TRY-LIVE" : "DEAD", s: s2, how });
  if (e.archived) {
    const a = await get(`/api/reader/archive?url=${encodeURIComponent(url)}`).catch(() => null);
    const total = (Date.now() - t) / 1000;
    if (a?.ok && a.d.kind === "listing")
      return { group, name, url, v: "ARCHIVE", s: total, how: `${why}; headlines on the Archive copy of ${a.d.archived?.at?.slice(0, 10)}: ${a.d.items.length}` };
    if (a?.ok && a.d.kind === "article") {
      const { chars } = textOf(a.d);
      if (chars >= 600) return { group, name, url, v: "ARCHIVE", s: total, how: `${why}; Archive copy of ${a.d.archived.at.slice(0, 10)}, ${chars} chars` };
      return end(total, `${why}; Archive copy of ${a.d.archived.at.slice(0, 10)}, only ${chars} chars`);
    }
    return end(total, `${why}; Archive: ${a?.d?.error?.message ?? "no answer"}`);
  }
  return end(s, `${why}; no Archive copy`);
}

const out = [];
for (let i = 0; i < rows.length; i += 4) {
  out.push(...(await Promise.all(rows.slice(i, i + 4).map(survey))));
  await new Promise((r) => setTimeout(r, 1500));
}
for (const o of out) console.log([o.group, o.name, o.v, `${o.s.toFixed(1)}s`, o.how, o.url].join("\t"));
const n = (v) => out.filter((o) => o.v === v).length;
console.log(`\n${out.length} links: ` + ["PLAYER", "LIVE", "READER", "LIST", "ARCHIVE", "CARD", "TRY-LIVE", "THIN", "DEAD", "PROBE-ERR"].map((v) => `${v} ${n(v)}`).join(" · "));
