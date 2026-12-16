/* Links to sites whose own players are made to be framed open in those players, so a video,
   post, track, map or shared doc shows inside the panel instead of a site that refuses it.
   Only the address is read: nothing is fetched to decide. */

export interface Embed {
  src: string;
  title: string;
  youtubeId?: string; // a single YouTube video, so the panel can check it exists
}

const pick = (v: string | null | undefined, re: RegExp) => (v && re.test(v) ? v : null);
const VIDEO_ID = /^[\w-]{6,20}$/;

/* YouTube's t=90, t=90s or t=1h2m3s, as the player's start=seconds */
function startAt(u: URL): string {
  const t = u.searchParams.get("t") ?? u.searchParams.get("start") ?? "";
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
  const s = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
  return s > 0 ? `?start=${s}` : "";
}

/* /maps/place/Jakarta, /maps/search/coffee, /maps/@-6.2,106.8,12z or ?q=… as a search */
function mapQuery(u: URL, parts: string[]): string | null {
  const q = u.searchParams.get("q") ?? u.searchParams.get("query");
  if (q) return q;
  if ((parts[1] === "place" || parts[1] === "search") && parts[2]) return decodeURIComponent(parts[2]).replace(/\+/g, " ");
  const at = /^@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(parts[1] ?? "");
  return at ? `${at[1]},${at[2]}` : null;
}

export function embedFor(url: string, pageHost = typeof window === "undefined" ? "" : window.location.hostname): Embed | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const raw = u.hostname.toLowerCase();
  const h = raw.replace(/^(www|m|mobile)\./, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (h === "youtube.com" || h === "music.youtube.com" || h === "youtu.be") {
    const v =
      h === "youtu.be" ? pick(parts[0], VIDEO_ID) :
      u.pathname === "/watch" ? pick(u.searchParams.get("v"), VIDEO_ID) :
      /^(shorts|embed|live)$/.test(parts[0] ?? "") ? pick(parts[1], VIDEO_ID) : null;
    if (v) return { src: `https://www.youtube-nocookie.com/embed/${v}${startAt(u)}`, title: "YouTube video", youtubeId: v };
    const list = u.pathname === "/playlist" ? pick(u.searchParams.get("list"), /^[\w-]{10,64}$/) : null;
    if (list) return { src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, title: "YouTube playlist" };
  }
  if (h === "vimeo.com") {
    const v = pick(parts[0], /^\d{5,12}$/);
    if (v) return { src: `https://player.vimeo.com/video/${v}`, title: "Vimeo video" };
  }
  if (h === "dailymotion.com" || h === "dai.ly") {
    const v = pick(h === "dai.ly" ? parts[0] : parts[0] === "video" ? parts[1] : null, /^x[\w]{4,12}$/);
    if (v) return { src: `https://www.dailymotion.com/embed/video/${v}`, title: "Dailymotion video" };
  }
  if (h === "tiktok.com" && parts[1] === "video") {
    const v = pick(parts[2], /^\d{8,25}$/);
    if (v) return { src: `https://www.tiktok.com/embed/v2/${v}`, title: "TikTok video" };
  }
  if (h === "instagram.com" && /^(p|reel|reels|tv)$/.test(parts[0] ?? "")) {
    const code = pick(parts[1], /^[\w-]{5,40}$/);
    const kind = parts[0] === "reels" ? "reel" : parts[0];
    if (code) return { src: `https://www.instagram.com/${kind}/${code}/embed/`, title: "Instagram post" };
  }
  if ((h === "x.com" || h === "twitter.com") && parts[1] === "status") {
    const v = pick(parts[2], /^\d{1,25}$/);
    if (v) return { src: `https://platform.twitter.com/embed/Tweet.html?id=${v}&dnt=true&theme=dark`, title: "Post on X" };
  }
  if (h === "open.spotify.com") {
    const p = /^intl-/.test(parts[0] ?? "") ? parts.slice(1) : parts;
    const v = pick(p[1], /^[A-Za-z0-9]{10,40}$/);
    if (v && /^(track|album|playlist|episode|show|artist)$/.test(p[0] ?? ""))
      return { src: `https://open.spotify.com/embed/${p[0]}/${v}`, title: "Spotify" };
  }
  if (h === "soundcloud.com" && parts.length >= 2 && !/^(discover|search|stream|you|upload|charts)$/.test(parts[0])) {
    const track = `https://soundcloud.com/${parts.map(encodeURIComponent).join("/")}`;
    return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(track)}&visual=true`, title: "SoundCloud" };
  }
  if (raw === "podcasts.apple.com" || raw === "music.apple.com") {
    const embedHost = raw === "podcasts.apple.com" ? "embed.podcasts.apple.com" : "embed.music.apple.com";
    return { src: `https://${embedHost}${u.pathname}${u.search}`, title: raw === "podcasts.apple.com" ? "Apple Podcasts" : "Apple Music" };
  }
  if ((/^google\.[a-z.]+$/.test(h) && parts[0] === "maps") || (/^maps\.google\.[a-z.]+$/.test(raw) && parts[0] === "maps")) {
    const q = mapQuery(u, parts);
    if (q) return { src: `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed`, title: `Map: ${q}` };
  }
  if (h === "docs.google.com") {
    const kinds: Record<string, [string, string]> = {
      document: ["preview", "Google Doc"],
      spreadsheets: ["preview", "Google Sheet"],
      presentation: ["embed", "Google Slides"],
    };
    const k = kinds[parts[0] ?? ""];
    const docId = parts[1] === "d" ? pick(parts[2], /^[\w-]{20,80}$/) : null;
    if (k && docId) return { src: `https://docs.google.com/${parts[0]}/d/${docId}/${k[0]}`, title: k[1] };
    // published documents (/d/e/<id>/pub) and forms (/forms/d/e/<id>/viewform) are made to be shown
    const pub = parts[1] === "d" && parts[2] === "e" ? pick(parts[3], /^[\w-]{20,120}$/) : null;
    if (pub && parts[0] === "forms") return { src: `https://docs.google.com/forms/d/e/${pub}/viewform?embedded=true`, title: "Google Form" };
    if (pub && k) return { src: `https://docs.google.com/${parts[0]}/d/e/${pub}/${parts[0] === "presentation" ? "embed" : "pubhtml"}`, title: k[1] };
  }
  if (h === "drive.google.com" && parts[0] === "file" && parts[1] === "d") {
    const f = pick(parts[2], /^[\w-]{20,80}$/);
    if (f) return { src: `https://drive.google.com/file/d/${f}/preview`, title: "Google Drive file" };
  }
  if (h === "loom.com" && parts[0] === "share") {
    const v = pick(parts[1], /^[\w-]{10,64}$/);
    if (v) return { src: `https://www.loom.com/embed/${v}`, title: "Loom video" };
  }
  if (h === "figma.com" && /^(file|design|proto|board)$/.test(parts[0] ?? ""))
    return { src: `https://www.figma.com/embed?embed_host=araknet&url=${encodeURIComponent(u.href)}`, title: "Figma" };
  if (h === "codepen.io") {
    const at = parts.indexOf("pen"); // /user/pen/id or /team/name/pen/id
    const v = at >= 1 ? pick(parts[at + 1], /^[\w-]{4,20}$/) : null;
    if (v) return { src: `https://codepen.io/${parts.slice(0, at).map(encodeURIComponent).join("/")}/embed/${v}?default-tab=result`, title: "CodePen" };
  }
  if ((h === "reddit.com" || h === "old.reddit.com" || h === "new.reddit.com") && parts[0] === "r" && parts[2] === "comments") {
    const sub = pick(parts[1], /^\w{2,32}$/);
    const post = pick(parts[3], /^[a-z0-9]{4,12}$/);
    if (sub && post) return { src: `https://embed.reddit.com/r/${sub}/comments/${post}/${encodeURIComponent(parts[4] ?? "_")}/?embed=true&theme=dark`, title: "Reddit post" };
  }
  if (h === "twitch.tv" && pageHost) {
    const video = parts[0] === "videos" ? pick(parts[1], /^\d{5,15}$/) : null;
    const channel = !video && parts.length === 1 ? pick(parts[0], /^\w{3,25}$/) : null;
    if (video || channel)
      return { src: `https://player.twitch.tv/?${video ? `video=${video}` : `channel=${channel}`}&parent=${encodeURIComponent(pageHost)}`, title: "Twitch" };
  }
  return null;
}

/* Word, Excel and PowerPoint files, by name: Microsoft's free viewer shows them from the link. */
export const OFFICE_FILE = /\.(docx?|xlsx?|pptx?)$/i;
export const officeViewer = (url: string) => `https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(url)}`;
