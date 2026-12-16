// A page that isn't one article — a news front page, a section, a shop's category, a page built
// by scripts that still carries its links — has no text for Reader, and Reader showed a few
// stray lines. What such a page is for is its links, so the panel shows those: the headlines
// in the page's body (not its menus, header or footer), each with its picture when it has one,
// each opening in the panel. Pure: reader.js hands it the HTML it already fetched.
import { JSDOM } from "jsdom";

const MAX_ITEMS = 40;
const MIN_ITEMS = 6; // fewer than this is not a list worth showing
// second-level labels under which a site's own name is the third label (detik.co.id, bbc.co.uk)
const SECOND_LEVEL = new Set(["co", "com", "net", "org", "ac", "go", "or", "web", "my", "gov", "edu", "sch", "biz", "id"]);

function siteOf(host) {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  const n = parts.length >= 3 && parts.at(-1).length === 2 && SECOND_LEVEL.has(parts.at(-2)) ? 3 : 2;
  return parts.slice(-n).join(".");
}

function pictureOf(img, base) {
  if (!img) return "";
  if (img.getAttribute("width") === "1" || img.getAttribute("height") === "1") return "";
  const raw =
    img.getAttribute("data-src") || img.getAttribute("data-lazy-src") || img.getAttribute("data-original") ||
    img.getAttribute("src") || (img.getAttribute("srcset") || img.getAttribute("data-srcset") || "").split(/\s+/)[0] || "";
  try {
    const u = new URL(raw, base);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}

const CHROME = "nav, header, footer, aside, form, [role=navigation], [role=banner], [role=contentinfo], [aria-hidden=true]";
const HEADING = "h1, h2, h3, h4";
const TITLE_CLASS = /title|headline|judul/i;
const BOX = "article, li, figure, [class*=card], [class*=item], [class*=story], [class*=post], [class*=article]";

/* The page's own links that read as headlines, in page order; [] when there are too few.
   A page that mostly points elsewhere (a list of events, each on its own site) gets its
   headline links to other sites. */
export function pageOutline(html, url) {
  const own = outline(html, url, true);
  return own.length ? own : outline(html, url, false).filter((i) => i.strong).length >= MIN_ITEMS
    ? outline(html, url, false).filter((i) => i.strong).slice(0, MAX_ITEMS).map(({ strong, ...item }) => item)
    : [];
}

function outline(html, url, sameSite) {
  const dom = new JSDOM(html, { url }); // runs no scripts, loads nothing
  const doc = dom.window.document;
  const base = new URL(url);
  const site = siteOf(base.hostname);
  const here = `${base.origin}${base.pathname}`.replace(/\/$/, "");
  const seen = new Set();
  const found = [];
  for (const a of doc.querySelectorAll("body a[href]")) {
    if (found.length >= MAX_ITEMS * 3) break;
    if (a.closest(CHROME)) continue;
    let href;
    try {
      href = new URL(a.getAttribute("href"), base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(href.protocol) || (sameSite && siteOf(href.hostname) !== site)) continue;
    href.hash = "";
    if (`${href.origin}${href.pathname}`.replace(/\/$/, "") === here || seen.has(href.href)) continue;
    // a headline: the link sits in a heading, holds one, or is styled as a title
    const inner = a.querySelector(HEADING) ?? a.querySelector("[class*=title], [class*=headline]");
    const strong = !!(a.closest(HEADING) || a.querySelector(HEADING) || TITLE_CLASS.test(`${a.className} ${a.parentElement?.className ?? ""}`) || inner);
    const title = (inner ?? a).textContent.replace(/\s+/g, " ").trim();
    // "Home", "More", a whole teaser block; in a list of other sites, a heading may be a short
    // name ("HackPrix Season 3")
    if (title.length < (!sameSite && strong ? 12 : 25) || title.length > 220) continue;
    seen.add(href.href);
    const box = a.closest(BOX) ?? a;
    found.push({
      strong,
      item: {
        title: title.slice(0, 160),
        url: href.href,
        image: pictureOf(a.querySelector("img") ?? box.querySelector("img"), base),
        by: "", facts: [], tags: [], state: "",
      },
    });
  }
  dom.window.close();
  if (!sameSite) return found.map((f) => ({ ...f.item, strong: f.strong }));
  // enough headlines: only those (no sidebar widgets, sign-in prompts or tag clouds)
  const strong = found.filter((f) => f.strong);
  const items = (strong.length >= MIN_ITEMS ? strong : found).slice(0, MAX_ITEMS).map((f) => f.item);
  return items.length >= MIN_ITEMS ? items : [];
}
