/* Reader or Live, per site. A site that allows being framed opens Live by
   default; once the user picks a view for a site, that site opens that way
   next time. Only explicit picks are stored. */

export type ViewMode = "reader" | "live";

const KEY = "araknetViewModes";
const MAX_SITES = 200;

function readAll(): Record<string, ViewMode> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as unknown;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Record<string, ViewMode> = {};
    for (const [host, mode] of Object.entries(raw as Record<string, unknown>)) {
      if (mode === "reader" || mode === "live") out[host] = mode;
    }
    return out;
  } catch {
    return {};
  }
}

export function storedViewMode(host: string): ViewMode | null {
  return host ? (readAll()[host] ?? null) : null;
}

export function storeViewMode(host: string, mode: ViewMode) {
  if (!host) return;
  try {
    const all = readAll();
    delete all[host]; // re-inserted last: the newest pick survives trimming
    all[host] = mode;
    const hosts = Object.keys(all);
    for (const h of hosts.slice(0, Math.max(0, hosts.length - MAX_SITES))) delete all[h];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the pick just isn't remembered */
  }
}
