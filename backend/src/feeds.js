// Sites whose pages show servers a bot check (Stack Overflow and the other Stack Exchange
// sites, npm, Medium) but publish their content openly elsewhere, for any reader:
//   Stack Exchange — its public API (api.stackexchange.com): a question and its top answers;
//   npm            — its registry (registry.npmjs.org) and the package's README from jsDelivr;
//   Medium         — RSS feeds of tags, people and publications, carrying the latest posts in full;
//   any RSS or Atom feed linked directly — its items as a list.
// Araknet doesn't get past bot checks; these are the sites' own open doors. Pure: reader.js
// does the fetching and sanitizes any HTML before it reaches the panel.
import { JSDOM } from "jsdom";

const clean = (s, n = 200) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const unescape = (s) =>
  String(s ?? "")
    .replace(/&quot;/g, '"').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");
const escape = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const plainText = (html) => unescape(String(html ?? "").replace(/<(br|\/p|\/h\d|\/li|\/pre)[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")).replace(/\n{3,}/g, "\n\n").trim();
const json = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const parse = (raw) => {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
};

/* ---------- Stack Exchange ---------- */

const SE_SITES = {
  "stackoverflow.com": ["stackoverflow", "Stack Overflow"],
  "superuser.com": ["superuser", "Super User"],
  "serverfault.com": ["serverfault", "Server Fault"],
  "askubuntu.com": ["askubuntu", "Ask Ubuntu"],
  "mathoverflow.net": ["mathoverflow.net", "MathOverflow"],
  "stackapps.com": ["stackapps", "Stack Apps"],
};
const SE_API = "https://api.stackexchange.com/2.3";

/* a question on a Stack Exchange site → the API addresses for it, or null */
export function stackQuestion(rawUrl) {
  const u = parse(rawUrl);
  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const sub = /^([a-z0-9-]+)\.stackexchange\.com$/.exec(host)?.[1];
  const [site, siteName] = SE_SITES[host] ?? (sub && sub !== "meta" && sub !== "api" ? [sub, `${sub} Stack Exchange`] : []);
  const id = /^\/(?:questions|q)\/(\d{1,12})(?:\/|$)/.exec(u.pathname)?.[1];
  if (!site || !id) return null;
  return {
    site, siteName,
    question: `${SE_API}/questions/${id}?site=${encodeURIComponent(site)}&filter=withbody`,
    answers: `${SE_API}/questions/${id}/answers?site=${encodeURIComponent(site)}&filter=withbody&sort=votes&order=desc&pagesize=5`,
  };
}

/* the API's answers as an article (HTML not yet sanitized), or null */
export function stackArticle(questionText, answersText, se) {
  const q = json(questionText)?.items?.[0];
  if (!q?.title || typeof q.body !== "string") return null;
  const answers = (json(answersText)?.items ?? []).filter((a) => typeof a.body === "string");
  const who = (o) => escape(unescape(o?.display_name ?? "someone"));
  const n = Number(q.answer_count) || 0;
  const head = `<p><em>Asked by ${who(q.owner)} · ${Number(q.score) || 0} votes · ${n} answer${n === 1 ? "" : "s"}${(q.tags ?? []).length ? ` · ${q.tags.slice(0, 5).map(escape).join(", ")}` : ""}</em></p>`;
  const parts = answers.map(
    (a) => `<h2>${a.is_accepted ? "Accepted answer" : "Answer"} by ${who(a.owner)} · ${Number(a.score) || 0} votes</h2>${a.body}`,
  );
  const more = n > answers.length ? `<p><em>${n - answers.length} more answer${n - answers.length === 1 ? "" : "s"} on the site.</em></p>` : "";
  const credit = `<p><em>From ${escape(se.siteName)}, written by its users and shared under ${escape(q.content_license || "CC BY-SA")}.</em></p>`;
  const contentHtml = `${head}${q.body}${parts.length ? `<hr>${parts.join("<hr>")}` : "<p><em>No answers yet.</em></p>"}${more}${credit}`;
  return {
    title: clean(unescape(q.title), 300),
    siteName: se.siteName,
    byline: clean(unescape(q.owner?.display_name), 100),
    excerpt: clean(plainText(q.body), 300),
    lang: "en",
    contentHtml,
    text: plainText(contentHtml),
  };
}

/* ---------- npm ---------- */

/* a package page on npmjs.com → the registry and README addresses, or null */
export function npmPackage(rawUrl) {
  const u = parse(rawUrl);
  if (!u || !/^(www\.)?npmjs\.com$/i.test(u.hostname)) return null;
  const m = /^\/package\/((?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*)(?:\/|$)/i.exec(u.pathname);
  if (!m) return null;
  const name = m[1].toLowerCase();
  return {
    name,
    meta: `https://registry.npmjs.org/${name.replace("/", "%2f")}/latest`,
    readmes: ["README.md", "readme.md", "Readme.md"].map((f) => `https://cdn.jsdelivr.net/npm/${name}@latest/${f}`),
  };
}

function repoUrl(repo) {
  const raw = typeof repo === "string" ? repo : repo?.url;
  const s = String(raw ?? "").replace(/^git\+/, "").replace(/^git:\/\//, "https://").replace(/\.git$/, "");
  const gh = /^github:(.+)$/.exec(s);
  const u = parse(gh ? `https://github.com/${gh[1]}` : s);
  return u && u.protocol === "https:" ? u.href : "";
}

/* the package as a Markdown file for the panel, or null */
export function npmText(metaText, readme, pkg) {
  const m = json(metaText);
  if (!m?.name) return null;
  const links = [
    m.homepage && parse(m.homepage)?.protocol === "https:" ? `[Homepage](${m.homepage})` : "",
    repoUrl(m.repository) ? `[Repository](${repoUrl(m.repository)})` : "",
  ].filter(Boolean);
  const facts = [`**Version** ${clean(m.version, 40)}`, m.license ? `**License** ${clean(typeof m.license === "string" ? m.license : m.license.type, 40)}` : "", ...links].filter(Boolean);
  const body = [
    `# ${clean(m.name, 120)}`,
    m.description ? clean(m.description, 500) : "",
    facts.join(" · "),
    "```bash\nnpm install " + clean(m.name, 120) + "\n```",
    readme ? `---\n\n${String(readme).slice(0, 190_000)}` : "_This package has no README._",
  ].filter(Boolean).join("\n\n");
  return { kind: "text", title: `${clean(m.name, 120)} ${clean(m.version, 40)} · npm`, format: "markdown", body, truncated: String(readme ?? "").length > 190_000 };
}

/* ---------- RSS and Atom ---------- */

/* a feed's items, or null if the text isn't RSS or Atom */
export function parseFeed(xml) {
  if (!/<(rss|feed|rdf:RDF)\b/i.test(String(xml).slice(0, 2000))) return null;
  let dom;
  try {
    dom = new JSDOM(xml, { contentType: "text/xml" });
  } catch {
    return null;
  }
  const doc = dom.window.document;
  const one = (el, ...names) => {
    for (const n of names) {
      const t = el.getElementsByTagName(n)[0]?.textContent?.trim();
      if (t) return t;
    }
    return "";
  };
  const feedTitle = one(doc.documentElement.getElementsByTagName("channel")[0] ?? doc.documentElement, "title");
  const entries = [...doc.getElementsByTagName("item"), ...doc.getElementsByTagName("entry")].slice(0, 40);
  const items = entries.map((el) => {
    const atomLink = [...el.getElementsByTagName("link")].find((l) => l.getAttribute("href") && (l.getAttribute("rel") ?? "alternate") === "alternate");
    return {
      title: unescape(one(el, "title")),
      link: atomLink?.getAttribute("href") || one(el, "link"),
      guid: one(el, "guid", "id"),
      by: unescape(one(el, "dc:creator", "author", "name")),
      date: one(el, "pubDate", "published", "updated", "dc:date"),
      tags: [...el.getElementsByTagName("category")].map((c) => c.getAttribute("term") || c.textContent).map((t) => clean(t, 40)).filter(Boolean),
      html: one(el, "content:encoded", "content") || one(el, "description", "summary"),
    };
  });
  dom.window.close();
  return { title: unescape(feedTitle), items };
}

const dateOf = (s) => {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
const firstImage = (html) => {
  const src = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i.exec(String(html ?? ""))?.[1];
  const u = src && parse(unescape(src));
  return u?.protocol === "https:" ? u.href : "";
};

/* a feed as the panel's list, or null */
export function feedListing(feed, pageUrl, source) {
  const items = feed.items
    .map((i) => {
      const u = parse(i.link);
      if (!u || !/^https?:$/.test(u.protocol) || !i.title) return null;
      if (/medium\.com$/.test(u.hostname)) u.search = ""; // ?source=rss-… is Medium's tracking
      return {
        title: clean(i.title, 160), url: u.href, image: firstImage(i.html), by: clean(i.by, 80),
        facts: [dateOf(i.date)].filter(Boolean), tags: i.tags.slice(0, 4), state: "",
      };
    })
    .filter(Boolean);
  if (!items.length) return null;
  return { kind: "listing", url: pageUrl, title: clean(feed.title, 160) || source, source, total: null, items, next: null, framable: false };
}

/* ---------- Medium ---------- */

const MEDIUM_RESERVED = new Set(["tag", "tags", "topics", "search", "m", "me", "p", "about", "plans", "membership", "creators", "policy", "jobs-at-medium", "feed", "new-story"]);

/* a Medium page → the feed that carries it, and the post's id when it is one post */
export function mediumFeed(rawUrl) {
  const u = parse(rawUrl);
  if (!u) return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);
  const postId = (slug) => /-([0-9a-f]{8,12})$/.exec(slug ?? "")?.[1] ?? null;
  if (host === "medium.com" || host === "www.medium.com") {
    if (parts[0] === "tag" && parts[1]) return { feed: `https://medium.com/feed/tag/${encodeURIComponent(parts[1])}`, post: null };
    if (!parts[0] || MEDIUM_RESERVED.has(parts[0]) || !/^@?[\w.-]+$/.test(parts[0])) return null;
    return { feed: `https://medium.com/feed/${parts[0]}`, post: postId(parts[1]) };
  }
  const sub = /^([a-z0-9-]+)\.medium\.com$/.exec(host)?.[1];
  if (!sub || sub === "www" || sub === "help" || sub === "policy") return null;
  return { feed: `https://${sub}.medium.com/feed`, post: postId(parts[0]) };
}

/* Medium's feed as a post (when the link is one, and the feed still carries it) or a list */
export function mediumResult(xml, m, pageUrl) {
  const feed = parseFeed(xml);
  if (!feed) return null;
  if (m.post) {
    const item = feed.items.find((i) => i.guid.endsWith(`/${m.post}`) || i.link.includes(m.post));
    if (!item?.html) return null; // older than the feed reaches: the page itself, or the Archive
    return {
      kind: "article",
      title: clean(item.title, 300), siteName: "Medium", byline: clean(item.by, 100),
      excerpt: clean(plainText(item.html), 300), lang: "", contentHtml: item.html, text: plainText(item.html),
    };
  }
  return feedListing(feed, pageUrl, "Medium");
}
