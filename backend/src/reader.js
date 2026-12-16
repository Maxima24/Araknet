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
import { PassThrough } from "node:stream";
import { JSDOM } from "jsdom";
import { Readability } from "@mozilla/readability";
import createDOMPurify from "dompurify";
import { YOUTUBE_HEADERS, parseVideoList, youtubeList } from "./youtube.js";
import { pageOutline } from "./outline.js";
import { feedListing, mediumFeed, mediumResult, npmPackage, npmText, parseFeed, stackArticle, stackQuestion } from "./feeds.js";
import { devpostHackathon, devpostList, hackathonFrom, hackathonSearches, parseHackathons } from "./devpost.js";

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
const PDF_LIMIT = 100 * 1024 * 1024; // streamed through to the person's browser, never held here
const TEXT_SHOW = 200_000; // characters of a text file the panel shows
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

// mode "body": the whole body, up to limit. "peek": a page or text file whole, anything else
// only its first bytes (enough to tell a PDF). "stream": the body as a stream, for the caller.
function getOnce(u, limit, mode = "body", timeoutMs = TIMEOUT_MS, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.get(
      u,
      {
        lookup: publicLookup,
        timeout: timeoutMs,
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5",
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en",
          ...extraHeaders,
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, u) });
        }
        // pictures, video and sound are shown by the person's own browser, straight from the
        // site: only the headers are needed here, never the bytes
        if (mode !== "stream" && /^(image|video|audio)\//i.test(String(res.headers["content-type"] ?? ""))) {
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.alloc(0) });
          return req.destroy();
        }
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const body =
          enc === "gzip" ? res.pipe(zlib.createGunzip()) :
          enc === "deflate" ? res.pipe(zlib.createInflate()) :
          enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
        if (mode === "stream") {
          body.on("close", () => req.destroy());
          return resolve({ status: res.statusCode, headers: res.headers, stream: body });
        }
        const kind = kindOf(contentType(res.headers), u.pathname);
        if (mode === "peek" && kind !== "html" && kind !== "text") {
          const done = (head) => {
            resolve({ status: res.statusCode, headers: res.headers, body: head });
            req.destroy();
          };
          body.once("data", (c) => done(c.subarray(0, 1024)));
          body.once("end", () => done(Buffer.alloc(0)));
          body.once("error", reject);
          return;
        }
        const chunks = [];
        let size = 0;
        body.on("data", (c) => {
          size += c.length;
          if (size <= limit) return void chunks.push(c);
          req.destroy();
          // a long text file is shown in part; a page has to be whole to be read
          if (mode === "peek" && kind === "text")
            return resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) });
          reject(
            Object.assign(new ReaderRefusal("that page is too large to open here", 413), {
              details: { framable: framable(res.headers), contentType: contentType(res.headers) },
            }),
          );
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

export async function fetchPublic(raw, limit, mode = "body", timeoutMs = TIMEOUT_MS, extraHeaders = {}) {
  let u = checkUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const r = await getOnce(u, limit, mode, timeoutMs, extraHeaders);
    if (!r.redirect) {
      if (r.status >= 400) r.stream?.destroy();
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

const fileTitle = (u) => {
  const last = u.pathname.split("/").filter(Boolean).pop() ?? u.hostname;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

// What a response is, from its type, or from its name when the type says nothing useful.
const OFFICE_TYPE = /^application\/(msword|vnd\.ms-(excel|powerpoint)|vnd\.openxmlformats-officedocument\.)/i;
const OFFICE_NAME = /\.(docx?|xlsx?|pptx?)$/i;
const TEXT_TYPE = /^(text\/|application\/([\w.-]+\+)?(json|xml|yaml|x-yaml|toml|javascript|ecmascript|x-ndjson|x-sh|sql)$)/i;
const TEXT_NAME = /\.(txt|md|markdown|csv|tsv|json|ndjson|ya?ml|toml|xml|log|ini|cfg|conf|js|mjs|ts|tsx|jsx|py|rb|go|rs|java|kt|c|h|cc|cpp|hpp|cs|swift|php|sh|sql|css|scss|r|lua|dart|sol)$/i;
const GENERIC_TYPE = /^(application\/(octet-stream|binary|x-download|force-download)|binary\/octet-stream|)$/i;
export function kindOf(type, pathname = "") {
  const t = String(type ?? "").toLowerCase();
  if (t === "text/html" || t === "application/xhtml+xml") return "html";
  if (t === "application/pdf" || t === "application/x-pdf") return "pdf";
  if (/^(image|video|audio)\//.test(t)) return "media";
  if (OFFICE_TYPE.test(t)) return "office";
  if (TEXT_TYPE.test(t)) return "text";
  if (GENERIC_TYPE.test(t)) {
    if (/\.pdf$/i.test(pathname)) return "pdf";
    if (OFFICE_NAME.test(pathname)) return "office";
    if (TEXT_NAME.test(pathname)) return "text";
  }
  return "other";
}

// How the panel lays a text file out.
export function textFormat(type, pathname = "") {
  const t = String(type ?? "").toLowerCase();
  if (t === "text/csv" || /\.csv$/i.test(pathname)) return "csv";
  if (t === "text/tab-separated-values" || /\.tsv$/i.test(pathname)) return "tsv";
  if (/(^application\/|\+)json$/.test(t) || /\.json$/i.test(pathname)) return "json";
  if (/^text\/(x-)?markdown$/.test(t) || /\.(md|markdown)$/i.test(pathname)) return "markdown";
  return "plain";
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const unescapeHtml = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === "#" ? String.fromCodePoint(parseInt(e.slice(1).replace(/^x/i, ""), e[1].toLowerCase() === "x" ? 16 : 10) || 32) : (ENTITIES[e.toLowerCase()] ?? m),
  );

// A page with no article (an app, a video site): what it says about itself in its meta tags,
// so the panel can show a card instead of an error. Plain strings only; the image must be http(s).
export function pagePreview(html, url) {
  const head = String(html).slice(0, 300_000);
  const meta = (...names) => {
    for (const name of names) {
      const tag = new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${name.replace(/[.:]/g, "\\$&")}["'][^>]*>`, "i").exec(head)?.[0];
      const content = tag && /\bcontent\s*=\s*(["'])([\s\S]*?)\1/i.exec(tag)?.[2];
      if (content?.trim()) return unescapeHtml(content).replace(/\s+/g, " ").trim();
    }
    return "";
  };
  const host = new URL(url).hostname.replace(/^www\./, "");
  const title = meta("og:title", "twitter:title") || unescapeHtml(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? "").replace(/\s+/g, " ").trim();
  const description = meta("og:description", "twitter:description", "description");
  let image = meta("og:image", "og:image:url", "twitter:image");
  try {
    image = image ? new URL(image, url).href : "";
  } catch {
    image = "";
  }
  if (!title && !description) return null;
  return {
    title: title.slice(0, 200),
    description: description.slice(0, 400),
    image: /^https?:\/\//i.test(image) ? image : "",
    siteName: (meta("og:site_name") || host).slice(0, 80),
  };
}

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

// A site that turns our server away, or can't be reached, may still be in the Internet Archive.
// Finding out takes about half a second; the copy itself often takes 7-15 s to come from the
// Archive, so the panel asks for it separately (archiveCopy) and says what it is waiting for.
const REFUSED = new Set([401, 403, 429, 451, 503]);
const ARCHIVE_TIMEOUT_MS = 30_000;
const ARCHIVE_PAGE_LIMIT = 6 * 1024 * 1024; // big news front pages run past 3 MB
export const archiveTime = (ts) =>
  `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}T${ts.slice(8, 10)}:${ts.slice(10, 12)}:${ts.slice(12, 14)}Z`;
async function findSnapshot(key) {
  const q = encodeURIComponent(key);
  const closest = await fetchPublic(`https://archive.org/wayback/available?url=${q}`, 64 * 1024, "body", 4_000)
    .then((r) => JSON.parse(decode(r.body, "")).archived_snapshots?.closest)
    .catch(() => null);
  const ts = String(closest?.timestamp ?? "");
  if (closest?.available && String(closest.status) === "200" && /^\d{14}$/.test(ts)) return ts;
  // the closest copy is a redirect or an empty page (NYT's often are): ask the Archive's index
  // for the latest good one, which takes 1-5 s
  const index = await fetchPublic(
    `https://web.archive.org/cdx/search/cdx?url=${q}&filter=statuscode:200&filter=mimetype:text/html&limit=-1&fl=timestamp`,
    4096, "body", 6_000,
  );
  const last = decode(index.body, "").trim().split("\n").pop();
  return /^\d{14}$/.test(last) ? last : null;
}

/* The address whose Archive copy reads best: Reddit's own design is built by scripts, its old
   design (old.reddit.com) is plain HTML with every post listed */
function archiveSource(key) {
  const u = new URL(key);
  if (!/^(www\.|new\.|np\.)?reddit\.com$/i.test(u.hostname)) return key;
  u.hostname = "old.reddit.com";
  return u.href;
}

export async function archiveCopy(rawUrl) {
  const key = checkUrl(rawUrl).href;
  const hit = cache.get(`archive:${key}`);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const source = archiveSource(key);
  const ts = await findSnapshot(source).catch(() => null);
  if (!ts) throw new ReaderRefusal("the Internet Archive has no copy of this page", 404);
  // id_ asks for the page exactly as it was saved, without the archive's own toolbar
  const res = await fetchPublic(`https://web.archive.org/web/${ts}id_/${source}`, ARCHIVE_PAGE_LIMIT, "peek", ARCHIVE_TIMEOUT_MS);
  if (kindOf(contentType(res.headers), res.url.pathname) !== "html")
    throw new ReaderRefusal("the Internet Archive's copy of this page can't be read here", 415);
  const html = decode(res.body, res.headers["content-type"]);
  const archived = { at: archiveTime(ts), copy: `https://web.archive.org/web/${ts}/${source}` };
  let article = null;
  try {
    article = extractArticle(html, source);
  } catch (e) {
    if (!(e instanceof ReaderRefusal)) throw e;
  }
  // a front page or a list: the links on the copy, which lead to the site's own pages
  if (!article || isThin(article)) {
    const list = outlineOf(html, source, article?.title, archived);
    if (list) return remember(`archive:${key}`, list);
  }
  if (!article) throw new ReaderRefusal("the Internet Archive's copy of this page has no readable article", 422);
  // a page that builds itself with scripts was saved as its bare frame: only the site's menu
  if (mostlyLinks(article.contentHtml) || article.text.length < 200)
    throw new ReaderRefusal("the Internet Archive's copy of this page is only the site's menu", 404);
  return remember(`archive:${key}`, { kind: "article", url: key, ...article, framable: false, archived });
}

/* Reader found next to nothing, or mostly links: not an article */
const isThin = (article) => article.text.length < 600 || mostlyLinks(article.contentHtml);

/* A page that is a list of links (a front page, a section) as the panel's list of them */
function outlineOf(html, url, title, archived) {
  const items = pageOutline(html, url);
  if (!items.length) return null;
  const host = new URL(url).hostname.replace(/^www\./, "");
  return {
    kind: "listing", url, title: pagePreview(html, url)?.title || title || host, source: host,
    total: null, items, next: null, framable: false, ...(archived ? { archived } : {}),
  };
}

/* Text that is mostly link text, and short: a menu, not a page */
function mostlyLinks(html) {
  const words = (s) => s.replace(/<[^>]*>/g, " ").replace(/&[#\w]+;/g, " ").replace(/\s+/g, " ").trim().length;
  const all = words(String(html ?? ""));
  let linked = 0;
  for (const m of String(html ?? "").matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)) linked += words(m[1]);
  return all < 3000 && linked > all * 0.6;
}

export async function archiveForPanel(rawUrl) {
  const { text, ...forPanel } = await archiveCopy(rawUrl);
  return forPanel;
}

/* Sites whose pages show servers a bot check but publish their content openly elsewhere
   (backend/src/feeds.js): Stack Exchange questions, npm packages, Medium. null: not one of
   them, or the open copy didn't have it — then the page itself, and the Archive, as usual. */
async function openDoor(key) {
  const se = stackQuestion(key);
  if (se) {
    const [q, a] = await Promise.all([se.question, se.answers].map((u) => fetchPublic(u, PAGE_LIMIT, "body", 8_000)));
    const art = stackArticle(decode(q.body, ""), decode(a.body, ""), se);
    return art && { kind: "article", url: key, ...art, contentHtml: sanitizeArticle(art.contentHtml, key), framable: false };
  }
  const npm = npmPackage(key);
  if (npm) {
    const meta = await fetchPublic(npm.meta, 512 * 1024, "body", 8_000);
    let readme = "";
    for (const r of npm.readmes) {
      const res = await fetchPublic(r, 1024 * 1024, "body", 8_000).catch(() => null);
      if (res) {
        readme = decode(res.body, res.headers["content-type"]);
        break;
      }
    }
    const file = npmText(decode(meta.body, ""), readme, npm);
    return file && { ...file, url: key, framable: false };
  }
  const md = mediumFeed(key);
  if (md) {
    const r = await fetchPublic(md.feed, PAGE_LIMIT, "body", 8_000);
    const out = mediumResult(decode(r.body, r.headers["content-type"]), md, key);
    if (out?.kind === "article")
      return { ...out, url: key, contentHtml: sanitizeArticle(out.contentHtml, key), framable: false };
    return out;
  }
  return null;
}

// "Not found" and "not acceptable" are also how some sites turn readers away (Amazon answers
// 404), and a page that really is gone may still be in the Archive
const ARCHIVE_TOO = new Set([404, 406, 410]);

/* Turned away, out of reach, or gone: say whether the Internet Archive holds a copy, and from
   when. A Devpost hackathon is looked up in Devpost's own list at the same time, for when the
   Archive has no copy. Throws the error, with what was found, unless that list has it. */
async function whenRefused(e, key, hint) {
  const status = e.details?.siteStatus;
  if (e instanceof ReaderUnreachable && (REFUSED.has(status) || ARCHIVE_TOO.has(status) || !status || e.details?.botCheck)) {
    const name = devpostHackathon(key);
    const [ts, one] = await Promise.all([
      findSnapshot(archiveSource(key)).catch(() => null),
      name ? devpostDetails(name, hint, key).catch(() => null) : null,
    ]);
    if (ts) e.details = { ...e.details, archived: archiveTime(ts) };
    else if (one) return remember(key, one);
  }
  throw e;
}

/* The small page a bot-check service sends instead of the site */
const BOT_CHECK = /captcha-delivery\.com|<title>\s*Just a moment\.\.\.\s*<\/title>|<title>\s*Attention Required! \| Cloudflare|_Incapsula_Resource|px-captcha|<title>\s*Pardon Our Interruption|<title>\s*Access Denied\s*<\/title>/i;
export const isBotCheck = (html) => html.length < 60_000 && BOT_CHECK.test(html);

/* A Devpost hackathon's details from Devpost's public list, found by its address or the link's words */
async function devpostDetails(name, hint, key) {
  for (const search of hackathonSearches(name, hint)) {
    const r = await fetchPublic(search, PAGE_LIMIT, "body").catch(() => null);
    const one = r && hackathonFrom(decode(r.body, ""), name, key);
    if (one) return one;
  }
  return null;
}

// hint: the words the link was on, when the panel knows them
export async function read(rawUrl, hint = "") {
  const key = checkUrl(rawUrl).href;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  // a YouTube search, channel or playlist: its videos, each playable in the panel
  const yt = youtubeList(key);
  if (yt) {
    const res = await fetchPublic(yt.fetch, PAGE_LIMIT, "body", TIMEOUT_MS, YOUTUBE_HEADERS).catch(() => null);
    const page = res && parseVideoList(decode(res.body, res.headers["content-type"]), yt, key);
    if (page?.videos.length) return remember(key, page);
    // nothing found: treated as any other page below
  }
  // Devpost's hackathon list: from the public feed the page itself is built from
  const dp = devpostList(key);
  if (dp) {
    const res = await fetchPublic(dp.fetch, PAGE_LIMIT, "body").catch(() => null);
    const page = res && parseHackathons(decode(res.body, ""), dp, key);
    if (page) return remember(key, page);
  }
  // Stack Exchange, npm, Medium: their own open copy, fresh and in under a second
  const door = await openDoor(key).catch(() => null);
  if (door) return remember(key, door);
  let res;
  try {
    res = await fetchPublic(key, PAGE_LIMIT, "peek");
  } catch (e) {
    return whenRefused(e, key, hint);
  }
  const url = res.url.href;
  const type = contentType(res.headers);
  const kind = kindOf(type, res.url.pathname);
  const asIs = { framable: framable(res.headers), contentType: type, url };
  const title = fileTitle(res.url);
  if (kind === "pdf" || res.body.subarray(0, 5).toString() === "%PDF-")
    return remember(key, { kind: "pdf", url, title, framable: asIs.framable });
  if (kind === "office")
    return remember(key, { kind: "office", url, title, size: Number(res.headers["content-length"]) || null, framable: false });
  if (kind === "text") {
    const all = decode(res.body, res.headers["content-type"]);
    // an RSS or Atom feed: its items, each opening in the panel, rather than its XML
    const feed = /xml|rss|atom/i.test(type) && parseFeed(all);
    const list = feed && feedListing(feed, url, new URL(url).hostname.replace(/^www\./, ""));
    if (list) return remember(key, list);
    const truncated = all.length > TEXT_SHOW || Number(res.headers["content-length"]) > res.body.length;
    return remember(key, { kind: "text", url, title, format: textFormat(type, res.url.pathname), body: all.slice(0, TEXT_SHOW), truncated, framable: asIs.framable });
  }
  if (kind !== "html")
    throw Object.assign(new ReaderRefusal("this kind of file doesn't open here — open the original instead", 415), { details: asIs });
  const html = decode(res.body, res.headers["content-type"]);
  // a bot check sent as an ordinary page (DataDome, Cloudflare, Imperva, PerimeterX): turned away
  if (isBotCheck(html))
    return whenRefused(
      Object.assign(new ReaderUnreachable("the site showed a bot check instead of the page"), {
        details: { siteStatus: res.status, botCheck: true, ...(asIs.framable ? {} : { framable: false }) },
      }),
      key,
      hint,
    );
  let article;
  try {
    article = extractArticle(html, url);
  } catch (e) {
    if (e instanceof ReaderRefusal) {
      // no article: a page of links that won't be framed shows them; anything else (an app, a
      // video page) may still show itself, and its card can
      const list = !asIs.framable && outlineOf(html, url);
      if (list) return remember(key, list);
      e.details = { ...asIs, preview: pagePreview(html, url) };
    }
    throw e;
  }
  // a front page or a section that won't be framed: its headlines, not Reader's stray lines
  if (!asIs.framable && isThin(article)) {
    const list = outlineOf(html, url, article.title);
    if (list) return remember(key, list);
    // little text and no list (a page its scripts build): the site's own card
    const preview = article.text.length < 600 && pagePreview(html, url);
    if (preview)
      throw Object.assign(new ReaderRefusal("this page has no readable article — open the original instead"), {
        details: { ...asIs, preview },
      });
  }
  return remember(key, { kind: "article", url, ...article, framable: asIs.framable });
}

// What the side panel receives: everything except the plain text, which stays on the server.
/* Whether a YouTube video exists and may play inside other apps, from YouTube's oEmbed:
   200 = yes; 400/404 = no such video (a mistyped or made-up link); 401/403 = its owner
   doesn't allow it, or it is private. playable: null when YouTube couldn't be asked. */
export async function videoCheck(id) {
  if (!/^[\w-]{11}$/.test(String(id ?? ""))) throw new ReaderRefusal("that is not a YouTube video id", 400);
  const hit = cache.get(`video:${id}`);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const watch = `https://www.youtube.com/watch?v=${id}`;
  try {
    const r = await fetchPublic(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`, 64 * 1024, "body", 6_000);
    const j = JSON.parse(decode(r.body, ""));
    return remember(`video:${id}`, {
      id, playable: true,
      title: String(j.title ?? "").slice(0, 200),
      channel: String(j.author_name ?? "").slice(0, 100),
    });
  } catch (e) {
    const status = e.details?.siteStatus;
    if (status === 400 || status === 404) return remember(`video:${id}`, { id, playable: false, reason: "missing" });
    if (status === 401 || status === 403) return remember(`video:${id}`, { id, playable: false, reason: "not-allowed" });
    return { id, playable: null };
  }
}

export async function readForPanel(rawUrl, hint) {
  const { text, ...forPanel } = await read(rawUrl, typeof hint === "string" ? hint : "");
  return forPanel;
}

// A page's plain text for "ask about this page", capped so one question stays a normal-sized
// prompt. Only readable articles qualify.
const QUESTION_TEXT_LIMIT = 12_000;
export async function readForQuestion(rawUrl) {
  const page = await read(rawUrl).catch((e) => {
    if (e.details?.archived) return archiveCopy(rawUrl); // the copy the panel is showing
    throw e;
  });
  const all = page.kind === "article" ? page.text : page.kind === "text" ? page.body : "";
  if (!all) throw new ReaderRefusal("I can't read this page well enough to answer about it — try the original.");
  const text = all.length > QUESTION_TEXT_LIMIT ? all.slice(0, QUESTION_TEXT_LIMIT) + "\n[…page continues]" : all;
  return { url: page.url, title: page.title, siteName: page.siteName ?? new URL(page.url).hostname, text };
}

// A PDF for Araknet's own viewer, streamed through: it must start like a PDF, and it is cut off
// past PDF_LIMIT. Nothing is held here, so a 90 MB report costs no memory.
export async function fileStream(rawUrl) {
  const res = await fetchPublic(rawUrl, PDF_LIMIT, "stream");
  const src = res.stream;
  const head = await new Promise((resolve, reject) => {
    let got = Buffer.alloc(0);
    const stop = () => {
      src.off("data", onData);
      src.off("end", onEnd);
      src.off("error", onError);
      src.pause();
    };
    const onData = (c) => {
      got = Buffer.concat([got, c]);
      if (got.length >= 5) stop(), resolve(got);
    };
    const onEnd = () => (stop(), resolve(got));
    const onError = (e) => (stop(), reject(new ReaderUnreachable(`the site could not be reached (${e.code ?? e.message})`)));
    src.on("data", onData);
    src.once("end", onEnd);
    src.once("error", onError);
  });
  if (head.subarray(0, 5).toString() !== "%PDF-") {
    src.destroy();
    throw new ReaderRefusal("only PDF documents open in the viewer", 415);
  }
  const out = new PassThrough();
  let size = head.length;
  out.write(head);
  src.on("data", (c) => {
    size += c.length;
    if (size > PDF_LIMIT) return void (src.destroy(), out.destroy(new ReaderRefusal("that document is too large to open here", 413)));
    if (!out.write(c)) src.pause();
  });
  out.on("drain", () => src.resume());
  out.on("close", () => src.destroy());
  src.once("end", () => out.end());
  src.once("error", (e) => out.destroy(e));
  src.resume();
  const plain = !res.headers["content-encoding"];
  return {
    name: fileTitle(res.url).replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "document.pdf",
    length: plain && Number(res.headers["content-length"]) > 0 ? Number(res.headers["content-length"]) : null,
    stream: out,
  };
}
