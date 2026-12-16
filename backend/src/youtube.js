// YouTube pages that are not one video — a search, a channel, a playlist — refuse to be shown
// inside other apps, and their content is built by scripts, so Reader finds nothing in them.
// The panel shows them as a list of videos instead, each of which plays in the panel's player.
// Everything here is pure: reader.js does the fetching (with the same public-address checks as
// every other page) and hands the HTML to parseVideoList.

const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const MAX_VIDEOS = 30;
const VIDEO_ID = /^[\w-]{11}$/;

// YouTube asks visitors in some countries (our server is in Sweden) to choose cookies first.
// "SOCS=CAI" is the answer "reject all", which is what Araknet chooses.
export const YOUTUBE_HEADERS = { cookie: "SOCS=CAI" };

/* What kind of list a YouTube address is, and the page to fetch for it; null for a single
   video, the home page, or anything else. */
export function youtubeList(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!HOSTS.has(u.hostname.toLowerCase())) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  const base = "https://www.youtube.com";
  if (parts[0] === "results") {
    const q = (u.searchParams.get("search_query") || u.searchParams.get("q") || "").trim();
    return q ? { kind: "search", query: q, fetch: `${base}/results?search_query=${encodeURIComponent(q)}` } : null;
  }
  if (parts[0] === "playlist") {
    const list = u.searchParams.get("list");
    return list && /^[\w-]+$/.test(list) ? { kind: "playlist", list, fetch: `${base}/playlist?list=${list}` } : null;
  }
  if (parts[0] === "hashtag" && parts[1]) {
    const tag = parts[1].replace(/[^\p{L}\p{N}_]/gu, "");
    return tag ? { kind: "search", query: `#${tag}`, fetch: `${base}/hashtag/${encodeURIComponent(tag)}` } : null;
  }
  // a channel and any of its tabs: its latest videos
  let channel = null;
  if (parts[0]?.startsWith("@") && /^@[\w.\-·]+$/u.test(parts[0])) channel = parts[0];
  else if (["channel", "c", "user"].includes(parts[0]) && parts[1] && /^[\w.\-]+$/.test(parts[1]))
    channel = `${parts[0]}/${parts[1]}`;
  if (channel) return { kind: "channel", channel, fetch: `${base}/${channel}/videos` };
  return null;
}

/* The ytInitialData object a YouTube page carries, or null. */
function initialData(html) {
  const start = html.indexOf("var ytInitialData = ");
  if (start < 0) return null;
  const from = start + "var ytInitialData = ".length;
  const end = html.indexOf(";</script>", from);
  if (end < 0) return null;
  try {
    return JSON.parse(html.slice(from, end));
  } catch {
    return null;
  }
}

const text = (v) =>
  typeof v === "string"
    ? v
    : v?.simpleText ?? v?.content ?? (Array.isArray(v?.runs) ? v.runs.map((r) => r.text ?? "").join("") : "");
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

function fromVideoRenderer(v) {
  return {
    id: v.videoId,
    title: text(v.title),
    channel: text(v.ownerText ?? v.longBylineText ?? v.shortBylineText),
    length: text(v.lengthText),
    meta: [text(v.viewCountText ?? v.shortViewCountText), text(v.publishedTimeText)].filter(Boolean).join(" · "),
  };
}

function fromLockup(l) {
  if (l.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") return null;
  const md = l.metadata?.lockupMetadataViewModel;
  const rows = md?.metadata?.contentMetadataViewModel?.metadataRows ?? [];
  const parts = rows.flatMap((r) => (r.metadataParts ?? []).map((p) => p.accessibilityLabel || text(p.text)));
  let length = "";
  for (const o of l.contentImage?.thumbnailViewModel?.overlays ?? [])
    for (const b of o.thumbnailBottomOverlayViewModel?.badges ?? []) length ||= text(b.thumbnailBadgeViewModel?.text);
  return { id: l.contentId, title: text(md?.title), channel: "", length, meta: parts.filter(Boolean).join(" · ") };
}

function fromShort(s) {
  const id = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId;
  const om = s.overlayMetadata ?? {};
  return {
    id,
    title: text(om.primaryText),
    channel: "",
    length: "Short",
    meta: (om.secondRow?.metadataParts ?? []).map((p) => text(p.text)).filter(Boolean).join(" · "),
  };
}

/* The videos a YouTube list page shows, in page order, at most MAX_VIDEOS. */
export function parseVideoList(html, list, pageUrl) {
  const data = initialData(html);
  if (!data) return null;
  const found = [];
  const seen = new Set();
  const add = (v) => {
    if (!v || !VIDEO_ID.test(v.id ?? "") || seen.has(v.id) || !v.title) return;
    seen.add(v.id);
    found.push({
      id: v.id,
      title: clip(v.title, 160),
      channel: clip(v.channel, 80),
      length: clip(v.length, 20),
      meta: clip(v.meta, 80),
    });
  };
  const walk = (o, depth) => {
    if (found.length >= MAX_VIDEOS || depth > 60 || !o || typeof o !== "object") return;
    if (Array.isArray(o)) return o.forEach((x) => walk(x, depth + 1));
    for (const [k, v] of Object.entries(o)) {
      if (k === "videoRenderer" || k === "gridVideoRenderer" || k === "playlistVideoRenderer") add(fromVideoRenderer(v));
      else if (k === "lockupViewModel") add(fromLockup(v));
      else if (k === "shortsLockupViewModel") add(fromShort(v));
      else walk(v, depth + 1);
    }
  };
  walk(data, 0);
  const og = /<meta property="og:title" content="([^"]*)"/.exec(html)?.[1];
  const name = og ? og.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">") : "";
  const title =
    list.kind === "search"
      ? `YouTube: ${list.query}`
      : clip(name, 120) || (list.kind === "channel" ? list.channel.replace(/^(channel|c|user)\//, "") : "YouTube playlist");
  return { kind: "videos", url: pageUrl, title, list: list.kind, videos: found, framable: false };
}
