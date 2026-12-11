// Solana: independent verification via JSON-RPC. URLs from event.json → verifiers.solana.rpc.<network>.
import { EVENT } from '../util.mjs';
const DEFAULTS = { 'mainnet-beta': ['https://api.mainnet-beta.solana.com'], devnet: ['https://api.devnet.solana.com'] };

export async function verifyTx(network, sig) {
  const urls = EVENT?.verifiers?.solana?.rpc?.[network] || DEFAULTS[network] || [];
  const errors = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(20000),
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getTransaction', params: [sig, { commitment: 'confirmed', maxSupportedTransactionVersion: 0 }] }) });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message);
      if (!j.result) return { ok: false, detail: 'not found' };
      return j.result.meta?.err ? { ok: false, detail: 'transaction failed' } : { ok: true, detail: `slot ${j.result.slot}` };
    } catch (e) { errors.push(`${url}: ${e.message}`); }
  }
  throw new Error(errors.join('; ') || `no RPC for solana ${network}`);
}
