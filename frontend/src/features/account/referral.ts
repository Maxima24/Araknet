import { useEffect } from "react";
import { create } from "zustand";
import { araknet, errorStatus } from "@/lib/data/araknet/client";
import type { ReferralResponse } from "@/lib/data/types";

/* Sold by a reseller. A shop's link or QR carries ?r=<code>; the code is kept
   in this browser, and once there is a user it is sent to the server, which
   from then on pays that shop's 10% of each answer straight to its own node.
   The first code a user brings stays. An unknown code is dropped silently. */

const CODE_KEY = "araknetReferral";
const APPLIED_KEY = "araknetReferralApplied"; // "<userId>:<code>"
const SOLD_BY_KEY = "araknetSoldBy";
const CODE_RE = /^[a-z0-9-]{3,32}$/;

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* storage blocked: the code lasts this visit only */
  }
};

interface SoldByState {
  name: string | null;
  set: (name: string | null) => void;
}
export const useSoldByStore = create<SoldByState>((set) => ({ name: null, set: (name) => set({ name }) }));

/* Keep a ?r= code from the address, then take it out of the address bar so a
   shared link doesn't carry it further by accident. Safe to call repeatedly. */
function captureFromUrl() {
  const url = new URL(window.location.href);
  const raw = url.searchParams.get("r");
  if (raw === null) return;
  const code = raw.trim().toLowerCase();
  if (CODE_RE.test(code) && !read(CODE_KEY)) write(CODE_KEY, code);
  url.searchParams.delete("r");
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/* Run on every page (from the providers), so a code is kept even on pages
   with no user yet, like the status page. */
export function useReferralCapture() {
  useEffect(() => {
    captureFromUrl();
    const name = read(SOLD_BY_KEY);
    if (name) useSoldByStore.getState().set(name);
  }, []);
}

let asked = ""; // "<userId>:<code>" already sent during this page load

/* Once there is a user: send the kept code to the server, before the first
   question if the visitor came through a shop's link. */
export function useReferral(userId: string) {
  useEffect(() => {
    if (!userId) return;
    captureFromUrl(); // child effects run before the providers' one
    const code = read(CODE_KEY);
    if (!code) return;
    const key = `${userId}:${code}`;
    if (asked === key || read(APPLIED_KEY) === key) return;
    asked = key;
    araknet<ReferralResponse>("/api/referral", { body: { userId, code } })
      .then((r) => {
        write(APPLIED_KEY, key);
        write(SOLD_BY_KEY, r.name);
        useSoldByStore.getState().set(r.name);
      })
      .catch((e) => {
        // unknown code: forget it; anything else is asked again on a later visit
        if (errorStatus(e) === 404) write(CODE_KEY, null);
      });
  }, [userId]);
}
