import type { ReaderArticle } from "@/lib/data/types";

/* Documents for sandboxed frames. A page from the web is only ever rendered
   inside <iframe sandbox="allow-scripts allow-popups" srcdoc=…> — an opaque
   origin that can't touch Araknet — with our own reading typography. Colours
   and type come from the --reader-* custom properties in globals.css, read at
   build time, so the palette has one source. */

const PALETTE = ["bg", "surface", "text", "muted", "line", "ember", "rose", "serif", "sans"] as const;
type Palette = Record<(typeof PALETTE)[number], string>;

function readPalette(): Palette {
  const cs = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    PALETTE.map((k) => [k, cs.getPropertyValue(`--reader-${k}`).trim().replace(/[<>{};]/g, "")]),
  ) as Palette;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/* a literal that is safe inside an inline <script> */
const jsString = (s: string) =>
  JSON.stringify(s).replace(/</g, "\\u003c").replace(/[\u2028\u2029]/g, "");

function nonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const rootVars = (p: Palette) => PALETTE.map((k) => `--${k}:${p[k]};`).join("");

/* the silk curve the brand uses instead of a straight rule, as a mask */
const SILK_MASK =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 14' preserveAspectRatio='none'><path d='M0 3 Q 250 13, 600 4' fill='none' stroke='black' stroke-width='1.2'/></svg>\") center / 100% 100% no-repeat";

const READER_CSS = `
*{box-sizing:border-box}
html{background:var(--bg);-webkit-text-size-adjust:100%;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--ember) 40%,var(--bg)) var(--bg)}
body{margin:0;color:var(--text);font:16.5px/1.78 var(--sans);overflow-wrap:break-word;text-rendering:optimizeLegibility}
::selection{background:var(--ember);color:var(--text)}
.rd{max-width:68ch;margin:0 auto;padding:30px clamp(20px,5vw,46px) 88px}
.rd-site{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--rose)}
.rd-title{font:400 clamp(28px,4.4vw,40px)/1.12 var(--serif);letter-spacing:-.02em;margin:10px 0 12px;text-wrap:balance}
.rd-by{color:var(--muted);font-size:14px}
.rd-silk{height:14px;margin:20px 0 26px;background:var(--ember);opacity:.5;-webkit-mask:${SILK_MASK};mask:${SILK_MASK}}
.rd-body h1,.rd-body h2,.rd-body h3,.rd-body h4,.rd-body h5{font-family:var(--serif);font-weight:400;letter-spacing:-.015em;line-height:1.25;margin:1.9em 0 .6em;text-wrap:balance}
.rd-body h1{font-size:1.75em}.rd-body h2{font-size:1.5em}.rd-body h3{font-size:1.25em}.rd-body h4,.rd-body h5{font-size:1.08em}
.rd-body p{margin:0 0 1.15em}
.rd-body a{color:color-mix(in srgb,var(--rose) 55%,var(--text));text-decoration:underline;text-decoration-color:color-mix(in srgb,var(--ember) 65%,transparent);text-decoration-thickness:1px;text-underline-offset:.24em;transition:color .2s,text-decoration-color .2s;cursor:pointer}
.rd-body a:hover{color:var(--text);text-decoration-color:var(--ember)}
.rd-body a:focus-visible{outline:2px solid var(--rose);outline-offset:2px;border-radius:3px}
.rd-body img,.rd-body video{max-width:100%;height:auto;border-radius:10px}
.rd-body figure{margin:1.7em 0}
.rd-body figcaption{color:var(--muted);font-size:13.5px;line-height:1.55;margin-top:.6em}
.rd-body blockquote{margin:1.5em 0;padding:.1em 0 .1em 1.2em;border-left:2px solid var(--ember);font-family:var(--serif);font-size:1.08em;font-style:italic;color:color-mix(in srgb,var(--text) 88%,var(--rose))}
.rd-body pre{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:14px 16px;overflow:auto;font:13px/1.6 ui-monospace,Menlo,Consolas,monospace}
.rd-body code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.88em;background:var(--surface);border-radius:5px;padding:1px 5px}
.rd-body pre code{background:none;padding:0}
.rd-body table{display:block;overflow-x:auto;border-collapse:collapse;font-size:14px;margin:1.5em 0}
.rd-body th,.rd-body td{border-bottom:1px solid var(--line);padding:8px 10px;text-align:left;vertical-align:top}
.rd-body th{color:var(--muted);font-weight:600}
.rd-body hr{border:0;height:14px;margin:2.2em 0;background:var(--ember);opacity:.4;-webkit-mask:${SILK_MASK};mask:${SILK_MASK}}
.rd-body ul,.rd-body ol{padding-left:1.4em}
.rd-body li{margin:.35em 0}
.rd-body li::marker{color:var(--ember)}
.rd-body sup{font-size:.7em;line-height:0}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
`;

/* Link clicks inside the reading view come back to the panel as
   {type:"araknet-open", href, newTab}; Esc and the expand shortcut are
   passed up as {type:"araknet-escape"} / {type:"araknet-expand"}. The
   parent checks the message's source and the URL scheme itself. */
const readerScript = (parentOrigin: string) => `(function(){
var O=${jsString(parentOrigin)};
function send(m){try{parent.postMessage(m,O)}catch(_){}}
function linkOf(t){while(t&&t.nodeType!==1)t=t.parentNode;return t&&t.closest?t.closest("a[href]"):null}
function go(e,newTab){
var a=linkOf(e.target);if(!a)return;
e.preventDefault();
var u;try{u=new URL(a.href)}catch(_){return}
var here=new URL(document.baseURI);
if(u.hash&&u.origin+u.pathname+u.search===here.origin+here.pathname+here.search){
var id=decodeURIComponent(u.hash.slice(1));var el=document.getElementById(id)||document.getElementsByName(id)[0];
if(el)el.scrollIntoView();return}
if(u.protocol==="http:"||u.protocol==="https:")send({type:"araknet-open",href:u.href,newTab:!!newTab});
}
document.addEventListener("click",function(e){if(e.button===0)go(e,e.metaKey||e.ctrlKey||e.shiftKey)},true);
document.addEventListener("auxclick",function(e){if(e.button===1)go(e,true)},true);
document.addEventListener("keydown",function(e){if(e.key==="Escape")send({type:"araknet-escape"});else if((e.metaKey||e.ctrlKey)&&e.shiftKey&&e.code==="KeyE"){e.preventDefault();send({type:"araknet-expand"})}});
})();`;

export function readerDocument(a: ReaderArticle): string {
  const n = nonce();
  const lang = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/.test(a.lang || "") ? a.lang : "en";
  const csp = [
    "default-src 'none'",
    "img-src http: https: data:",
    "media-src http: https:",
    "font-src http: https: data:",
    "style-src 'unsafe-inline'",
    `script-src 'nonce-${n}'`,
    "form-action 'none'",
  ].join("; ");
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8">
<base href="${esc(a.url)}" target="_self">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(a.title || "")}</title>
<style>:root{color-scheme:dark;${rootVars(readPalette())}}${READER_CSS}</style>
<script nonce="${n}">${readerScript(location.origin)}</script>
</head><body><article class="rd" dir="auto">
<header>${a.siteName ? `<div class="rd-site">${esc(a.siteName)}</div>` : ""}
<h1 class="rd-title">${esc(a.title || "")}</h1>${a.byline ? `<div class="rd-by">${esc(a.byline)}</div>` : ""}
<div class="rd-silk" aria-hidden="true"></div></header>
<div class="rd-body">${a.contentHtml || ""}</div>
</article></body></html>`;
}

/* ---------- print: a document the AI wrote, on paper ---------- */

const PRINT_CSS = `
@page{margin:20mm 18mm}
*{box-sizing:border-box}
html{background:white}
body{margin:0;color:black;font:11.5pt/1.62 var(--serif)}
p{margin:0 0 9pt;orphans:3;widows:3}
.md-h{display:flex;gap:9pt;align-items:center;font:400 16pt/1.25 var(--serif);letter-spacing:-.01em;margin:16pt 0 7pt;break-after:avoid}
.md-h .bar{width:2.2pt;height:1em;background:var(--ember);flex-shrink:0}
.md-ol,.md-ul{list-style:none;padding:0;margin:7pt 0}
.md-ol li,.md-ul li{display:flex;gap:8pt;margin:4pt 0;break-inside:avoid}
.md-ol .num{min-width:1.5em;color:var(--ember);font-variant-numeric:tabular-nums}
.md-ol .num:after{content:"."}
.md-ul .check{color:var(--ember);display:inline-flex;padding-top:3pt}
.md-ul .check svg{width:8pt;height:8pt}
.md-code{font:9.5pt/1.5 ui-monospace,Menlo,Consolas,monospace;background:color-mix(in srgb,black 5%,white);border-radius:5pt;padding:8pt 10pt;white-space:pre-wrap;break-inside:avoid}
.md-inlinecode{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.9em}
a{color:inherit;text-decoration:underline;text-decoration-color:var(--ember);text-underline-offset:2pt}
.mdlink-glyph,.mdlink-host,.mdlink-tag,.doccard-ic,.doccard-open,.doccard-preview{display:none}
.doccard{display:block;border:0;background:none;padding:0;font:inherit;color:inherit;text-align:left;margin:6pt 0}
.doccard-kicker{display:none}
.doccard-title{font-style:italic}
svg{max-width:100%}
`;

/* Our own rendered markdown (React-escaped text, http(s) links only), styled
   for paper. The title becomes the document title, which browsers offer as
   the file name when saving as PDF. */
export function printDocument(title: string, renderedHtml: string): string {
  const p = readPalette();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>${esc(title)}</title>
<style>:root{color-scheme:light;--serif:${p.serif};--sans:${p.sans};--ember:${p.ember}}${PRINT_CSS}</style>
</head><body><main class="md">${renderedHtml}</main></body></html>`;
}
