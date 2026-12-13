/* Links in answers. Only http(s) ever becomes clickable — javascript:, data:,
   mailto:, relative paths and anything else stay plain text. */

export function safeHttpUrl(raw: string): string | null {
  const s = raw.trim();
  if (!/^https?:\/\//i.test(s)) return null;
  try {
    const u = new URL(s);
    if ((u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname) return null;
    // user:pass@host links are a classic disguise for where a link really goes
    if (u.username || u.password) return null;
    return u.href;
  } catch {
    return null;
  }
}

export function isPdfUrl(url: string): boolean {
  try {
    return /\.pdf$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/* "en.wikipedia.org" — the hostname without a leading www. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/* A bare URL shown in prose reads as host + path, trimmed to a glance. */
export function shortUrl(url: string, max = 42): string {
  try {
    const u = new URL(url);
    const path = u.pathname === "/" ? "" : decodePath(u.pathname).replace(/\/$/, "");
    const s = hostOf(url) + path + (u.search || u.hash ? "…" : "");
    return s.length > max ? s.slice(0, max - 1) + "…" : s;
  } catch {
    return url;
  }
}

/* The last path segment, for a PDF's download name. */
export function fileNameOf(url: string, fallback = "document.pdf"): string {
  try {
    const seg = decodePath(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "");
    const clean = seg.replace(/[\\/:*?"<>|]+/g, "-").trim();
    if (!clean) return fallback;
    return /\.pdf$/i.test(clean) ? clean : clean + ".pdf";
  } catch {
    return fallback;
  }
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

/* A bare URL in prose swallows the punctuation after it ("see https://x.com.").
   Strip trailing punctuation, and a closing bracket only when it is unbalanced
   — so wiki-style paths like /wiki/Web_(spider) keep theirs. */
export function trimBareUrl(raw: string): string {
  let s = raw;
  for (;;) {
    const last = s.slice(-1);
    if (/[.,;:!?'"*_~”’»]/.test(last)) s = s.slice(0, -1);
    else if (last === ")" && count(s, "(") < count(s, ")")) s = s.slice(0, -1);
    else if (last === "]" && count(s, "[") < count(s, "]")) s = s.slice(0, -1);
    else return s;
  }
}
