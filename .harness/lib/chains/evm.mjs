// EVM chains: independent verification via JSON-RPC. RPC URLs come from event.json →
// verifiers.evm.rpc.<network> (an array; the first that answers wins).
import { EVENT } from '../util.mjs';

export async function rpc(network, method, params) {
  const urls = EVENT?.verifiers?.evm?.rpc?.[network] || [];
  if (!urls.length) throw new Error(`no RPC configured for EVM network "${network}" in event.json verifiers.evm.rpc`);
  const errors = [];
  for (const url of urls) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      if (j.error) throw new Error(j.error.message); return j.result;
    } catch (e) { errors.push(`${url}: ${e.message}`); }
  }
  throw new Error(errors.join('; '));
}
export async function verifyTx(network, txid) {
  const rcpt = await rpc(network, 'eth_getTransactionReceipt', [txid]);
  if (!rcpt) return { ok: false, detail: 'no receipt (not mined or wrong network)' };
  return rcpt.status === '0x1' ? { ok: true, detail: `block ${parseInt(rcpt.blockNumber, 16)}` } : { ok: false, detail: 'transaction reverted' };
}
