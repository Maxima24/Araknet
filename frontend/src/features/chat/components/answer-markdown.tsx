"use client";

import React from "react";
import { ArrowUpRight, Check, FileText } from "lucide-react";
import { useViewerStore } from "@/features/viewer/store";
import { hostOf, isPdfUrl, safeHttpUrl, shortUrl, trimBareUrl } from "@/lib/links";
import { cn } from "@/utils/cn";

/* A tiny hand-rolled markdown renderer for answers — headings, bold, inline
   code, links, fenced code, ordered and unordered lists — styled to the
   reference: serif headings with a red bar, red-outlined step numbers, red
   check chips. Links are unmistakable and open in the side panel. A fenced
   ```document block is not shown inline: it becomes a card that opens the
   document in the panel. */

type Block =
  | { kind: "h"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ol"; items: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "code"; text: string }
  | { kind: "doc"; title: string; body: string };

const OL = /^\s*\d+[.)]\s+/;
const UL = /^\s*[-*•]\s+/;
const HEAD = /^\s*#{1,4}\s+/;
const FENCE = /^\s*```/;
const DOC_OPEN = /^\s*```\s*document\b(.*)$/i;
const FENCE_CLOSE = /^\s*```\s*$/;
const FENCE_WITH_INFO = /^\s*```\s*\S/;

/* ```document title="Cover letter" — the title is optional. */
function docTitle(info: string): string {
  const m = /title\s*=\s*(?:"([^"]*)"|'([^']*)'|“([^”]*)”|(\S+))/i.exec(info);
  const t = (m?.[1] ?? m?.[2] ?? m?.[3] ?? m?.[4] ?? "").trim();
  return t || "Document";
}

function parse(text: string): Block[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const doc = DOC_OPEN.exec(line);
    if (doc) {
      /* Runs to a bare closing fence. Code blocks inside the document (a
         fence with a language) are part of it; with no closing fence at all,
         the rest of the answer is the document. */
      const buf: string[] = [];
      let nested = false;
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (FENCE_CLOSE.test(l) && !nested) break;
        if (FENCE_CLOSE.test(l)) nested = false;
        else if (FENCE_WITH_INFO.test(l)) nested = true;
        buf.push(l);
        i++;
      }
      i++;
      blocks.push({ kind: "doc", title: docTitle(doc[1]), body: buf.join("\n").replace(/^\n+|\s+$/g, "") });
      continue;
    }
    if (FENCE.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({ kind: "code", text: buf.join("\n") });
      continue;
    }
    if (HEAD.test(line)) {
      blocks.push({ kind: "h", text: line.replace(HEAD, "").trim() });
      i++;
      continue;
    }
    if (OL.test(line)) {
      const items: string[] = [];
      while (i < lines.length && OL.test(lines[i])) {
        items.push(lines[i].replace(OL, "").trim());
        i++;
      }
      blocks.push({ kind: "ol", items });
      continue;
    }
    if (UL.test(line)) {
      const items: string[] = [];
      while (i < lines.length && UL.test(lines[i])) {
        items.push(lines[i].replace(UL, "").trim());
        i++;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }
    const buf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !HEAD.test(lines[i]) &&
      !OL.test(lines[i]) &&
      !UL.test(lines[i]) &&
      !FENCE.test(lines[i])
    ) {
      buf.push(lines[i].trim());
      i++;
    }
    blocks.push({ kind: "p", text: buf.join(" ") });
  }
  return blocks;
}

/* ---------- the reveal ----------
   A freshly paid answer is already complete; it is revealed word by word in a
   fixed window (0.6–1.5 s, whatever its length) so it reads as arriving. The
   whole text is in the page from the first frame — only its opacity moves —
   so links, document cards and screen readers see the full answer at once.
   Long answers reveal a few words per step, never more than MAX_STEPS steps. */

const MAX_STEPS = 220;
export const REVEAL_FADE_MS = 280; // each word's own fade

export function revealPlan(text: string): { group: number; step: number; total: number } {
  const count = Math.max(1, text.split(/\s+/).filter(Boolean).length);
  const group = Math.ceil(count / MAX_STEPS);
  const steps = Math.ceil(count / group);
  const total = Math.min(1500, Math.max(600, 300 + steps * 12));
  return { group, step: (total - REVEAL_FADE_MS) / Math.max(1, steps - 1), total };
}

/* Hands out reveal positions in reading order while an answer renders. */
interface RevealClock {
  n: number;
  group: number;
}

function at(clock: RevealClock | undefined): React.CSSProperties | undefined {
  if (!clock) return undefined;
  return { "--i": Math.floor(clock.n++ / clock.group) } as React.CSSProperties;
}

function words(text: string, clock: RevealClock | undefined, key: () => number): React.ReactNode[] {
  if (!clock || !text) return text ? [text] : [];
  return text.split(/(\s+)/).map((tok) =>
    tok && !/^\s+$/.test(tok) ? (
      <span className="w" style={at(clock)} key={key()}>
        {tok}
      </span>
    ) : (
      tok
    ),
  );
}

/* Inline tokens, leftmost first: `code`, **bold**, [text](url "title"),
   <https://autolink>, and bare https://… URLs. Code wins, so a URL inside
   backticks stays literal. */
const INLINE =
  /(`[^`\n]+`)|(\*\*[^*]+\*\*)|(\[((?:[^[\]\n]|\[[^[\]\n]*\])+)\]\(\s*<?((?:[^\s()<>]|\([^\s()<>]*\))+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\))|(<(https?:\/\/[^\s<>]+)>)|(https?:\/\/[^\s<>]+)/gi;

function inline(text: string, noLinks = false, clock?: RevealClock): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const re = new RegExp(INLINE.source, INLINE.flags);
  let last = 0;
  let k = 0;
  const key = () => k++;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let tok = m[0];
    let tail = "";
    let node: React.ReactNode;
    if (m[1]) {
      node = (
        <code key={k++} className={cn("md-inlinecode", clock && "w")} style={at(clock)}>
          {tok.slice(1, -1)}
        </code>
      );
    } else if (m[2]) {
      node = <b key={k++}>{inline(tok.slice(2, -2), noLinks, clock)}</b>;
    } else if (m[3]) {
      // [text](url): a link only if the url is http(s); otherwise just the text
      const href = safeHttpUrl(m[5]);
      // no "where it leads" hint when the link text already says it
      const named = !!href && m[4].toLowerCase().includes(hostOf(href).toLowerCase());
      // a link arrives whole; plain bracketed text arrives word by word
      node =
        href && !noLinks ? (
          <MdLink key={k++} href={href} bare={named} reveal={at(clock)}>
            {inline(m[4], true)}
          </MdLink>
        ) : (
          <React.Fragment key={k++}>{inline(m[4], true, clock)}</React.Fragment>
        );
    } else {
      const raw = m[7] ?? trimBareUrl(m[8]);
      if (m[8]) {
        tail = m[8].slice(raw.length); // punctuation the URL gave back
        tok = raw;
      }
      const href = safeHttpUrl(raw);
      node =
        href && !noLinks ? (
          <MdLink key={k++} href={href} bare reveal={at(clock)}>
            {shortUrl(href)}
          </MdLink>
        ) : (
          <React.Fragment key={k++}>{words(raw, clock, key)}</React.Fragment>
        );
    }
    if (m.index > last) parts.push(...words(text.slice(last, m.index), clock, key));
    parts.push(node);
    if (tail) parts.push(...words(tail, clock, key));
    last = m.index + tok.length + tail.length;
  }
  if (last < text.length) parts.push(...words(text.slice(last), clock, key));
  return parts;
}

/* A link in an answer: an ember silk underline, a glyph, and where it leads
   (unless its text already says — `bare`).
   A plain click opens it in the side panel; ⌘/Ctrl-click, shift-click and
   middle-click keep the browser's own new-tab behaviour. */
function MdLink({
  href,
  bare,
  reveal,
  children,
}: {
  href: string;
  bare?: boolean;
  /* its place in a reveal, when the answer is being revealed */
  reveal?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const pdf = isPdfUrl(href);
  const host = hostOf(href);
  return (
    <a
      className={cn("mdlink", pdf && "pdf", reveal && "w")}
      style={reveal}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      onClick={(ev) => {
        if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        ev.preventDefault();
        const words = ev.currentTarget.querySelector(".mdlink-text")?.textContent?.trim();
        useViewerStore.getState().openUrl(href, words && words !== href ? words : undefined);
      }}
    >
      <span className="mdlink-text">{children}</span>
      {pdf ? (
        <span className="mdlink-tag" aria-label="(PDF)">
          PDF
        </span>
      ) : (
        <ArrowUpRight className="mdlink-glyph" aria-hidden="true" />
      )}
      {!bare && host && <span className="mdlink-host">{host}</span>}
    </a>
  );
}

/* ---------- plain text (copy, previews) ---------- */

function plainInline(s: string, withUrls: boolean): string {
  return s
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[((?:[^[\]\n]|\[[^[\]\n]*\])+)\]\(\s*<?([^\s)>]+)>?[^)]*\)/g, (_, t: string, u: string) =>
      withUrls && safeHttpUrl(u) ? `${t} (${u})` : t,
    )
    .replace(/<(https?:\/\/[^\s<>]+)>/g, "$1");
}

/* Markdown → readable plain text: no #, **, backticks or fences. Links keep
   their address in brackets unless `withUrls` is off (previews). */
export function toPlainText(md: string, withUrls = true): string {
  return md
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => !FENCE.test(l))
    .map((l) => {
      if (HEAD.test(l)) return plainInline(l.replace(HEAD, "").trim(), withUrls);
      if (UL.test(l)) return "• " + plainInline(l.replace(UL, "").trim(), withUrls);
      return plainInline(l, withUrls);
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/* The first line that reads like prose — a document card's one-line preview. */
function previewOf(body: string): string {
  const lines = toPlainText(body, false)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  const prose = lines.find((l, i) => i > 0 || !body.trimStart().startsWith("#")) ?? lines[0] ?? "";
  return prose.length > 160 ? prose.slice(0, 159) + "…" : prose;
}

export const wordCount = (body: string) => toPlainText(body, false).split(/\s+/).filter(Boolean).length;

function DocumentCard({ title, body, style }: { title: string; body: string; style?: React.CSSProperties }) {
  const words = wordCount(body);
  return (
    <button
      type="button"
      className={cn("doccard mdblk", style && "w")}
      style={style}
      aria-label={`Open document: ${title}`}
      onClick={() => useViewerStore.getState().open({ kind: "doc", title, body })}
    >
      <span className="doccard-ic" aria-hidden="true">
        <FileText />
      </span>
      <span className="doccard-body">
        <span className="doccard-kicker">
          Document · {words} word{words === 1 ? "" : "s"}
        </span>
        <span className="doccard-title">{title}</span>
        {body && <span className="doccard-preview">{previewOf(body)}</span>}
      </span>
      <span className="doccard-open">
        Open <ArrowUpRight aria-hidden="true" />
      </span>
    </button>
  );
}

export function AnswerMarkdown({ text, reveal = false }: { text: string; reveal?: boolean }) {
  const blocks = parse(text);
  const plan = reveal ? revealPlan(text) : null;
  const clock: RevealClock | undefined = plan ? { n: 0, group: plan.group } : undefined;
  const unit = (base: string) => cn(base, clock && "w");
  return (
    <div
      className={cn("md", plan && "inkreveal")}
      style={plan ? ({ "--step": `${plan.step}ms` } as React.CSSProperties) : undefined}
    >
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "h":
            return (
              <div className="md-h mdblk" key={i}>
                <span className={unit("bar")} style={at(clock)} />
                <span>{inline(b.text, false, clock)}</span>
              </div>
            );
          case "ol":
            return (
              <ol className="md-ol mdblk" key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>
                    <span className={unit("num")} style={at(clock)}>
                      {j + 1}
                    </span>
                    <span>{inline(item, false, clock)}</span>
                  </li>
                ))}
              </ol>
            );
          case "ul":
            return (
              <ul className="md-ul mdblk" key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>
                    <span className={unit("check")} style={at(clock)}>
                      <Check />
                    </span>
                    <span>{inline(item, false, clock)}</span>
                  </li>
                ))}
              </ul>
            );
          case "code":
            return (
              <pre className={unit("md-code mdblk")} style={at(clock)} key={i}>
                {b.text}
              </pre>
            );
          case "doc":
            return <DocumentCard key={i} title={b.title} body={b.body} style={at(clock)} />;
          default:
            return (
              <p className="mdblk" key={i}>
                {inline(b.text, false, clock)}
              </p>
            );
        }
      })}
    </div>
  );
}
