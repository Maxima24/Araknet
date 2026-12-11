import React from "react";
import { Check } from "lucide-react";

/* A tiny hand-rolled markdown renderer for answers — headings, bold, inline
   code, fenced code, ordered and unordered lists — styled to the reference:
   serif headings with a red bar, red-outlined step numbers, red check chips. */

type Block =
  | { kind: "h"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ol"; items: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "code"; text: string };

const OL = /^\s*\d+[.)]\s+/;
const UL = /^\s*[-*•]\s+/;
const HEAD = /^\s*#{1,4}\s+/;

function parse(text: string): Block[] {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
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
      !/^\s*```/.test(lines[i])
    ) {
      buf.push(lines[i].trim());
      i++;
    }
    blocks.push({ kind: "p", text: buf.join(" ") });
  }
  return blocks;
}

/* Inline: **bold** and `code`. */
function inline(text: string): React.ReactNode {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let k = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) parts.push(<b key={k++}>{tok.slice(2, -2)}</b>);
    else
      parts.push(
        <code key={k++} className="md-inlinecode">
          {tok.slice(1, -1)}
        </code>,
      );
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function AnswerMarkdown({ text }: { text: string }) {
  const blocks = parse(text);
  /* Inside a freshly settled answer (.reveal) the blocks cascade in with a
     40ms stagger; reduced-motion renders them instantly. */
  const d = (i: number) => ({ "--d": `${Math.min(i, 12) * 40}ms` }) as React.CSSProperties;
  return (
    <div className="md">
      {blocks.map((b, i) => {
        switch (b.kind) {
          case "h":
            return (
              <div className="md-h mdblk" style={d(i)} key={i}>
                <span className="bar" />
                {inline(b.text)}
              </div>
            );
          case "ol":
            return (
              <ol className="md-ol mdblk" style={d(i)} key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>
                    <span className="num">{j + 1}</span>
                    <span>{inline(item)}</span>
                  </li>
                ))}
              </ol>
            );
          case "ul":
            return (
              <ul className="md-ul mdblk" style={d(i)} key={i}>
                {b.items.map((item, j) => (
                  <li key={j}>
                    <span className="check">
                      <Check />
                    </span>
                    <span>{inline(item)}</span>
                  </li>
                ))}
              </ul>
            );
          case "code":
            return (
              <pre className="md-code mdblk" style={d(i)} key={i}>
                {b.text}
              </pre>
            );
          default:
            return (
              <p className="mdblk" style={d(i)} key={i}>
                {inline(b.text)}
              </p>
            );
        }
      })}
    </div>
  );
}
