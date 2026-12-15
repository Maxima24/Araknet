/* The browser wallet's two secret keys: one for the Fiber node's identity, one for its
   CKB funds (the address people send testnet CKB to). Made here with the browser's own
   random generator and kept only in this browser's storage — Araknet's servers never
   see them. Clearing this site's data loses the wallet, which the page says plainly. */

export const WALLET_STORAGE_KEY = "araknet.fiberWallet.v1";

export interface WalletKeys {
  fiberKey: string; // 32 bytes, hex without 0x
  ckbKey: string; // 32 bytes, hex without 0x
  createdAt: number;
}

const HEX64 = /^[0-9a-f]{64}$/;

export function loadKeys(): WalletKeys | null {
  try {
    const raw = localStorage.getItem(WALLET_STORAGE_KEY);
    if (!raw) return null;
    const k = JSON.parse(raw) as Partial<WalletKeys>;
    if (typeof k.fiberKey !== "string" || typeof k.ckbKey !== "string") return null;
    if (!HEX64.test(k.fiberKey) || !HEX64.test(k.ckbKey)) return null;
    return { fiberKey: k.fiberKey, ckbKey: k.ckbKey, createdAt: Number(k.createdAt) || 0 };
  } catch {
    return null;
  }
}

const randomHex = () => {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

export function createKeys(): WalletKeys {
  const keys = { fiberKey: randomHex(), ckbKey: randomHex(), createdAt: Date.now() };
  localStorage.setItem(WALLET_STORAGE_KEY, JSON.stringify(keys));
  return keys;
}

export function hexToBytes(hex: string): Uint8Array {
  const h = hex.replace(/^0x/, "");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export const randomPreimage = (): `0x${string}` => `0x${randomHex()}`;
