// Opens a web page or PDF for Araknet's side panel, so a link in an answer can be read
// without leaving the app. Araknet's server fetches the page, keeps the readable article
// (Mozilla Readability) and sanitizes it (DOMPurify). This module never knows payments exist.
//
// The server fetches URLs that come from users and model answers, so every connection is
// checked: only http/https on the default ports, and the address the socket actually
// connects to must be public. The check runs inside the DNS lookup the socket uses, so a
// redirect or a name that re-resolves to 127.0.0.1 (our Fiber nodes' RPC) is refused.
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";
import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import createDOMPurify from "dompurify";

export class ReaderRefusal extends Error {
  httpClass = "refusal";
  constructor(message, httpStatus = 422) {
    super(message);
    this.httpStatus = httpStatus;
  }
}
export class ReaderUnreachable extends Error {
  httpClass = "transport";
  httpStatus = 502;
}

const PAGE_LIMIT = 3 * 1024 * 1024;
const FILE_LIMIT = 15 * 1024 * 1024;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;
const USER_AGENT = "Mozilla/5.0 (compatible; AraknetReader/1.0)";

// Everything that is not the public internet.
const blocked = new net.BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
]) blocked.addSubnet(ip, bits, "ipv4");
for (const [ip, bits] of [
  ["::", 128], ["::1", 128], ["100::", 64], ["2001:db8::", 32], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
]) blocked.addSubnet(ip, bits, "ipv6");

export function isPublicAddress(address) {
  const family = net.isIP(address);
  if (!family) return false;
  if (family === 4) return !blocked.check(address, "ipv4");
  const v6 = address.toLowerCase();
  // IPv4 carried inside IPv6 (mapped ::ffff:a.b.c.d, NAT64 64:ff9b::a.b.c.d) is judged as IPv4.
  const embedded = v6.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
  if (embedded) return isPublicAddress(embedded[1]);
  const hex = v6.match(/^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const n = (parseInt(hex[1], 16) << 16) | parseInt(hex[2], 16);
    return isPublicAddress([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join("."));
  }
  return !blocked.check(address, "ipv6");
}

// Used as the socket's own lookup, so the address checked is the address connected to.
function publicLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    const bad = addresses.find((a) => !isPublicAddress(a.address));
    if (bad || addresses.length === 0)
      return callback(Object.assign(new Error(`${hostname} is not a public address`), { code: "ARAKNET_BLOCKED" }));
    if (options?.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

export function checkUrl(raw) {
  let u;
  try {
    u = new URL(String(raw ?? "").trim());
  } catch {
    throw new ReaderRefusal("that is not a web address", 400);
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new ReaderRefusal("only http and https pages open here", 400);
  if (u.username || u.password) throw new ReaderRefusal("addresses with credentials don't open here", 400);
  if (u.port && !((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443")))
    throw new ReaderRefusal("only standard web ports open here", 400);
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, "")) && !isPublicAddress(u.hostname.replace(/^\[|\]$/g, "")))
    throw new ReaderRefusal("that address is not on the public internet", 400);
  u.hash = "";
  return u;
}

function getOnce(u, limit) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.get(
      u,
      {
        lookup: publicLookup,
        timeout: TIMEOUT_MS,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en",
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, u) });
        }
        // pictures, video and sound are shown by the person's own browser, straight from the
        // site: only the headers are needed here, never the bytes
        if (/^(image|video|audio)\//i.test(String(res.headers["content-type"] ?? ""))) {
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.alloc(0) });
          return req.destroy();
        }
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const body =
          enc === "gzip" ? res.pipe(zlib.createGunzip()) :
          enc === "deflate" ? res.pipe(zlib.createInflate()) :
          enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
        const chunks = [];
        let size = 0;
        body.on("data", (c) => {
          size += c.length;
          if (size > limit) {
            req.destroy();
            reject(
              Object.assign(new ReaderRefusal("that page is too large to open here", 413), {
                details: { framable: framable(res.headers), contentType: contentType(res.headers) },
              }),
            );
          } else chunks.push(c);
        });
        body.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
        body.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new ReaderUnreachable("the site took too long to answer")));
    req.on("error", (e) =>
      reject(
        e instanceof ReaderRefusal || e instanceof ReaderUnreachable ? e :
        e.code === "ARAKNET_BLOCKED" ? new ReaderRefusal("that address is not on the public internet", 400) :
        new ReaderUnreachable(`the site could not be reached (${e.code ?? e.message})`),
      ),
    );
  });
}

async function fetchPublic(raw, limit) {
  let u = checkUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const r = await getOnce(u, limit);
    if (!r.redirect) {
      if (r.status >= 400)
        // a site that refuses our server may still open in the person's own browser. A refusal
        // page's headers say nothing sure about the real page's, except an outright "never frame me"
        throw Object.assign(new ReaderUnreachable(`the site answered ${r.status}`), {
          details: { siteStatus: r.status, ...(framable(r.headers) ? {} : { framable: false }) },
        });
      return { url: u, ...r };
    }
    u = checkUrl(r.redirect.href); // every hop is checked again
  }
  throw new ReaderUnreachable("the site redirected too many times");
}

const isPdf = (res) => /application\/pdf/i.test(String(res.headers["content-type"] ?? "")) || res.body.subarray(0, 5).toString() === "%PDF-";
const fileTitle = (u) => decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? u.hostname);

const contentType = (headers) => String(headers["content-type"] ?? "text/html").split(";")[0].trim().toLowerCase();

// Whether the site lets other sites show it in a frame (X-Frame-Options / CSP frame-ancestors).
export function framable(headers) {
  if (headers["x-frame-options"]) return false;
  const csp = [headers["content-security-policy"]].flat().filter(Boolean).join(";");
  const fa = csp.split(";").map((d) => d.trim()).find((d) => /^frame-ancestors\b/i.test(d));
  return !fa || /(^|\s)\*(\s|$)/.test(fa.replace(/^frame-ancestors/i, ""));
}

function decode(body, contentType) {
  const label = /charset=([^;]+)/i.exec(String(contentType ?? ""))?.[1]?.trim().replace(/["']/g, "") || "utf-8";
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

const ALLOWED_TAGS = [
  "a", "abbr", "b", "blockquote", "br", "caption", "code", "dd", "del", "div", "dl", "dt", "em",
  "figcaption", "figure", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "ins", "kbd", "li",
  "mark", "ol", "p", "pre", "q", "s", "small", "span", "strong", "sub", "sup", "table", "tbody",
  "td", "tfoot", "th", "thead", "time", "tr", "u", "ul",
];
const ALLOWED_ATTR = ["href", "src", "alt", "title", "width", "height", "colspan", "rowspan", "datetime", "lang"];
const httpOnly = (v) => /^https?:\/\//i.test(v ?? "");

// Article HTML that is safe to hand to the browser: no scripts, styles, frames, forms or
// event handlers; links and images only over http(s), absolute, opening outside the frame.
export function sanitizeArticle(html, baseUrl) {
  const { window } = new JSDOM("", { url: baseUrl });
  const purify = createDOMPurify(window);
  purify.addHook("afterSanitizeAttributes", (node) => {
    if (node.hasAttribute("href")) {
      const abs = (() => { try { return new URL(node.getAttribute("href"), baseUrl).href; } catch { return ""; } })();
      if (httpOnly(abs)) {
        node.setAttribute("href", abs);
        node.setAttribute("rel", "noopener noreferrer");
      } else node.removeAttribute("href");
    }
    if (node.tagName === "IMG") {
      const abs = (() => { try { return new URL(node.getAttribute("src") ?? "", baseUrl).href; } catch { return ""; } })();
      if (httpOnly(abs)) {
        node.setAttribute("src", abs);
        node.setAttribute("loading", "lazy");
        node.setAttribute("referrerpolicy", "no-referrer");
      } else node.remove();
    }
  });
  const clean = purify.sanitize(html, { ALLOWED_TAGS, ALLOWED_ATTR, ALLOW_DATA_ATTR: false, ALLOW_ARIA_ATTR: false });
  window.close();
  return clean;
}

export function extractArticle(html, url) {
  const dom = new JSDOM(html, { url }); // jsdom runs no scripts and loads no resources by default
  const doc = dom.window.document;
  const lang = doc.documentElement.getAttribute("lang") || "";
  const article = new Readability(doc, { charThreshold: 300 }).parse();
  dom.window.close();
  if (!article?.content) throw new ReaderRefusal("this page has no readable article — open the original instead");
  return {
    title: article.title || new URL(url).hostname,
    siteName: article.siteName || new URL(url).hostname.replace(/^www\./, ""),
    byline: article.byline || "",
    excerpt: article.excerpt || "",
    lang: article.lang || lang,
    contentHtml: sanitizeArticle(article.content, url),
    text: (article.textContent || "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

// Small in-memory cache so reopening a link (back/forward in the panel) is instant.
const cache = new Map();
const CACHE_MS = 10 * 60_000;
function remember(key, value) {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return value;
}

export async function read(rawUrl) {
  const key = checkUrl(rawUrl).href;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const res = await fetchPublic(key, FILE_LIMIT);
  const url = res.url.href;
  if (isPdf(res)) return remember(key, { kind: "pdf", url, title: fileTitle(res.url), framable: framable(res.headers) });
  const asIs = { framable: framable(res.headers), contentType: contentType(res.headers), url };
  const type = asIs.contentType;
  if (!/html/i.test(type))
    throw Object.assign(new ReaderRefusal("this kind of file doesn't open here — open the original instead", 415), { details: asIs });
  if (res.body.length > PAGE_LIMIT)
    throw Object.assign(new ReaderRefusal("that page is too large to open here", 413), { details: asIs });
  const html = decode(res.body, res.headers["content-type"]);
  let article;
  try {
    article = extractArticle(html, url);
  } catch (e) {
    if (e instanceof ReaderRefusal) e.details = asIs; // no article (a video page, an app): the site itself may still show
    throw e;
  }
  return remember(key, { kind: "article", url, ...article, framable: asIs.framable });
}

// What the side panel receives: everything except the plain text, which stays on the server.
export async function readForPanel(rawUrl) {
  const { text, ...forPanel } = await read(rawUrl);
  return forPanel;
}

// A page's plain text for "ask about this page", capped so one question stays a normal-sized
// prompt. Only readable articles qualify.
const QUESTION_TEXT_LIMIT = 12_000;
export async function readForQuestion(rawUrl) {
  const page = await read(rawUrl);
  if (page.kind !== "article" || !page.text)
    throw new ReaderRefusal("I can't read this page well enough to answer about it — try the original.");
  const text = page.text.length > QUESTION_TEXT_LIMIT ? page.text.slice(0, QUESTION_TEXT_LIMIT) + "\n[…page continues]" : page.text;
  return { url: page.url, title: page.title, siteName: page.siteName, text };
}

// The bytes of a PDF, so Araknet's own viewer can show it inside the panel.
export async function file(rawUrl) {
  const res = await fetchPublic(rawUrl, FILE_LIMIT);
  if (res.body.subarray(0, 5).toString() !== "%PDF-") throw new ReaderRefusal("only PDF documents open in the viewer", 415);
  return { name: fileTitle(res.url).replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "document.pdf", bytes: res.body };
}
