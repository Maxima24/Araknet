"use client";

import { useEffect, useRef } from "react";
import { Copy, Download, Printer } from "lucide-react";
import { AnswerMarkdown, toPlainText, wordCount } from "@/features/chat/components/answer-markdown";
import { PanelHead } from "@/features/viewer/components/panel-parts";
import { printDocument } from "@/features/viewer/reader-document";
import { useAppStore } from "@/stores/app-store";

/* "Cover letter" → "cover-letter" */
function fileSlug(title: string): string {
  const s = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return s || "document";
}

/* A document the AI wrote, at reading measure, with the three things you do
   with a document: copy it, keep it, print it. */
export function DocumentView({ title, body }: { title: string; body: string }) {
  const showToast = useAppStore((s) => s.showToast);
  const articleRef = useRef<HTMLElement>(null);
  const printRef = useRef<HTMLIFrameElement | null>(null);
  const words = wordCount(body);

  useEffect(() => () => printRef.current?.remove(), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(toPlainText(body));
      showToast("Document copied.");
    } catch {
      showToast("Clipboard unavailable — select the text to copy it.");
    }
  }

  function download() {
    const blob = new Blob([body.trimEnd() + "\n"], { type: "text/markdown;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = fileSlug(title) + ".md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }

  /* Only the document goes to the printer: a paper-styled copy in a hidden
     frame of its own (no scripts in it), printed from there. */
  function print() {
    const html = articleRef.current?.innerHTML;
    if (!html) return;
    printRef.current?.remove();
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-same-origin allow-modals");
    f.setAttribute("aria-hidden", "true");
    f.tabIndex = -1;
    f.className = "printframe";
    f.onload = () => {
      try {
        f.contentWindow?.focus();
        f.contentWindow?.print();
      } catch {
        showToast("Printing isn't available here — download the document instead.");
      }
    };
    f.srcdoc = printDocument(title, html);
    document.body.appendChild(f);
    printRef.current = f;
  }

  return (
    <>
      <PanelHead
        kicker={
          <>
            <span className="vw-tag">Document</span>
            <span className="vw-host">
              {words} word{words === 1 ? "" : "s"}
            </span>
          </>
        }
        title={title}
        tools={
          <>
            <button type="button" className="vw-act" onClick={copy}>
              <Copy /> Copy
            </button>
            <button type="button" className="vw-act" onClick={download}>
              <Download /> Download .md
            </button>
            <button type="button" className="vw-act" onClick={print}>
              <Printer /> Print / Save as PDF
            </button>
          </>
        }
      />
      <div className="vw-body">
        <div className="vw-scroll">
          <article className="vw-doc" ref={articleRef}>
            <AnswerMarkdown text={body} />
          </article>
        </div>
      </div>
    </>
  );
}
