// Devpost (devpost.com and each hackathon's <name>.devpost.com) shows servers like ours a bot
// check instead of its pages, and refuses to be framed. Araknet doesn't get past bot checks.
// What Devpost does serve to readers is the public feed its own hackathon list is built from
// (devpost.com/api/hackathons; its robots.txt allows every reader). So the list, and a
// hackathon's details, come from there. Everything here is pure: reader.js does the fetching.

const API = "https://devpost.com/api/hackathons";
const PER_PAGE = 24;
// subdomains that are Devpost's own sites, not hackathons
const NOT_HACKATHONS = new Set(["www", "help", "info", "secure", "post", "api", "blog", "support", "status", "manage"]);

/* devpost.com/hackathons with its search and filters → the feed address for the same list */
export function devpostList(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!/^(www\.)?devpost\.com$/i.test(u.hostname) || !/^\/hackathons\/?$/.test(u.pathname)) return null;
  const api = new URL(API);
  let kept = 0;
  for (const [k, v] of u.searchParams) {
    if (kept >= 20 || !/^[a-z_]{1,30}(\[\])?$/.test(k) || v.length > 100) continue;
    api.searchParams.append(k, v);
    kept++;
  }
  if (!api.searchParams.has("per_page")) api.searchParams.set("per_page", String(PER_PAGE));
  const page = Math.max(1, Number.parseInt(u.searchParams.get("page") ?? "1", 10) || 1);
  return { fetch: api.href, search: (u.searchParams.get("search") ?? "").trim().slice(0, 80), page };
}

/* <name>.devpost.com (any of its pages) → the hackathon's name in the address */
export function devpostHackathon(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  const m = /^([a-z0-9][a-z0-9-]{0,62})\.devpost\.com$/i.exec(u.hostname);
  return m && !NOT_HACKATHONS.has(m[1].toLowerCase()) ? m[1].toLowerCase() : null;
}

const plain = (s) =>
  String(s ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
const clip = (s, n) => plain(s).slice(0, n);
const STATES = new Set(["open", "upcoming", "ended"]);

function httpsUrl(raw) {
  const s = String(raw ?? "");
  try {
    const u = new URL(s.startsWith("//") ? `https:${s}` : s);
    return u.protocol === "https:" ? u.href : "";
  } catch {
    return "";
  }
}

function item(h) {
  const url = httpsUrl(h?.url);
  if (!url || !h?.title) return null;
  const prize = plain(h.prize_amount);
  const others = Number(h.prizes_counts?.other) || 0;
  const people = Number(h.registrations_count) || 0;
  const facts = [
    clip(h.displayed_location?.location, 60),
    clip(h.submission_period_dates, 60),
    h.open_state === "open" ? clip(h.time_left_to_submission, 40) : "",
    prize && !/^\D*0$/.test(prize) ? `${clip(prize, 30)} in prizes` : others ? `${others} non-cash prize${others === 1 ? "" : "s"}` : "",
    people ? `${people.toLocaleString("en-US")} taking part` : "",
  ].filter(Boolean);
  return {
    title: clip(h.title, 160),
    url,
    image: httpsUrl(h.thumbnail_url),
    by: clip(h.organization_name, 80),
    facts,
    tags: (Array.isArray(h.themes) ? h.themes : []).map((t) => clip(t?.name, 40)).filter(Boolean).slice(0, 4),
    state: STATES.has(h.open_state) ? h.open_state : "",
  };
}

function feed(text) {
  try {
    const j = JSON.parse(text);
    return Array.isArray(j?.hackathons) ? j : null;
  } catch {
    return null;
  }
}

/* The feed's answer as a list for the panel, or null if it isn't the feed */
export function parseHackathons(text, list, pageUrl) {
  const j = feed(text);
  if (!j) return null;
  const items = j.hackathons.map(item).filter(Boolean);
  const total = Number(j.meta?.total_count) || items.length;
  const per = Number(j.meta?.per_page) || PER_PAGE;
  let next = null;
  if (list.page * per < total && items.length) {
    const u = new URL(pageUrl);
    u.searchParams.set("page", String(list.page + 1));
    next = u.href;
  }
  return {
    kind: "listing",
    url: pageUrl,
    title: list.search ? `Hackathons on Devpost: “${list.search}”` : "Hackathons on Devpost",
    source: "Devpost",
    total,
    items,
    next,
    framable: false,
  };
}

/* One hackathon from a feed search, if the search found the one at this address */
export function hackathonFrom(text, name, pageUrl) {
  const j = feed(text);
  const h = j?.hackathons.find((x) => devpostHackathon(httpsUrl(x?.url)) === name);
  const one = h && item(h);
  if (!one) return null;
  return {
    kind: "listing",
    url: pageUrl,
    title: one.title,
    source: "Devpost",
    total: 1,
    items: [one],
    next: null,
    note: "Devpost turned Araknet's reader away, and the Internet Archive has no copy of this page. These are the hackathon's details from Devpost's own list.",
    framable: false,
  };
}

/* Feed searches that should find the hackathon at <name>.devpost.com: its name in the address,
   then the words the link was on (a short address like "devwoc" isn't in the hackathon's title) */
export function hackathonSearches(name, hint = "") {
  const words = String(hint).replace(/\s+/g, " ").trim().slice(0, 80);
  const qs = [name.replace(/[-_]+/g, " ")];
  if (words.length >= 3 && words.toLowerCase() !== qs[0]) qs.push(words);
  return qs.map((q) => `${API}?search=${encodeURIComponent(q)}&per_page=24`);
}
