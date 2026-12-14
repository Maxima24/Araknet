/* Receipt verification in the browser — the same check as scripts/verify.mjs:
   strip a leading "0x", lowercase, require 64 hex digits on both sides, then
   sha256 over the preimage's 32 bytes (not its text) must equal the payment
   hash the Fiber invoice was locked to. Nothing here trusts the app. */

export type Verdict = "match" | "mismatch" | "malformed" | "unavailable";

export interface Verification {
  verdict: Verdict;
  /** sha256(preimage) as computed here, when it could be computed */
  computed?: string;
}

const hex = (s: unknown) => String(s ?? "").replace(/^0x/, "").toLowerCase();
const HEX64 = /^[0-9a-f]{64}$/;

export async function verifyReceipt(preimage: unknown, paymentHash: unknown): Promise<Verification> {
  const pre = hex(preimage);
  const hash = hex(paymentHash);
  if (!HEX64.test(pre) || !HEX64.test(hash)) return { verdict: "malformed" };
  // WebCrypto exists only on secure pages (https, or localhost)
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return { verdict: "unavailable" };
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) bytes[i] = parseInt(pre.slice(i * 2, i * 2 + 2), 16);
  const digest = new Uint8Array(await subtle.digest("SHA-256", bytes));
  const computed = Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
  return { verdict: computed === hash ? "match" : "mismatch", computed };
}

export const VERIFIED_LINE =
  "Your browser recomputed sha256(preimage); it equals the payment hash the Fiber node settled.";

export const verdictText: Record<Verdict, string> = {
  match: "Verified",
  mismatch: "Doesn't match",
  malformed: "Can't be read",
  unavailable: "Needs a secure page",
};

/* What each ledger row is, in words, for the receipts table. */
const ROLE_LABEL: Record<string, string> = {
  answer: "answer",
  commission: "commission",
  commission_ext: "outside reseller's 10%",
  topup: "topup",
  refund: "refund",
  wallet_in: "from your wallet",
  wallet_out: "to your wallet",
};
export const roleLabel = (role: string | null | undefined, welcome?: boolean) =>
  welcome ? "topup · starter" : (ROLE_LABEL[String(role)] ?? String(role ?? "—"));

/* A settled row with nothing for the browser to check, and why. */
export function noProofNote(role: string | null | undefined, status: string | null | undefined): string | null {
  if (status !== "SETTLED") return null;
  if (role === "wallet_out") return "Paid to your wallet: the preimage is theirs";
  if (role === "commission_ext") return "Keysend: the proof is on the reseller's node";
  return null;
}
