// Bitcoin Cash: independent verification over the Electrum protocol (WebSocket JSON-RPC).
// Servers default below; an entry can override them in event.json → verifiers.bch.electrum.<network>.
import { EVENT } from '../util.mjs';

const DEFAULTS = {
  mainnet: ['wss://bch.imaginary.cash:50004', 'wss://electrum.imaginary.cash:50004'],
  chipnet: ['wss://chipnet.imaginary.cash:50004', 'wss://chipnet.bch.ninja:50004'],
};
const servers = (network) => EVENT?.verifiers?.bch?.electrum?.[network] || DEFAULTS[network] || [];

export async function electrum(network, method, params = []) {
  const errors = [];
  for (const url of servers(network)) {
    try { return await call(url, method, params); } catch (e) { errors.push(`${url}: ${e.message}`); }
  }
  throw new Error(`no BCH ${network} Electrum server answered ${method} (${errors.join('; ') || 'none configured'})`);
}
function call(url, method, params) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const timer = setTimeout(() => { ws.close(); reject(new Error('timeout')); }, 20000);
    ws.onopen = () => ws.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }));
    ws.onmessage = (m) => {
      clearTimeout(timer); ws.close();
      const r = JSON.parse(String(m.data));
      r.error ? reject(new Error(r.error.message || JSON.stringify(r.error))) : resolve(r.result);
    };
    ws.onerror = () => { clearTimeout(timer); reject(new Error('connection failed')); };
  });
}

export const getTx = (network, txid) => electrum(network, 'blockchain.transaction.get', [txid, true]);
export const getBalance = (network, address) => electrum(network, 'blockchain.address.get_balance', [address]);
export const getUtxos = (network, address) => electrum(network, 'blockchain.address.listunspent', [address]);
export const getHistory = (network, address) => electrum(network, 'blockchain.address.get_history', [address]);
export async function utxoSet(network, address) {
  return (await getUtxos(network, address)).map((u) => `${u.tx_hash}:${u.tx_pos}:${u.value}`).sort().join(',');
}
export function paysTo(tx, address, sats) {
  const strip = (a) => String(a || '').replace(/^(bitcoincash|bchtest|bchreg):/, '');
  return (tx.vout || []).some((o) => {
    const addrs = [o.scriptPubKey?.address, ...(o.scriptPubKey?.addresses || [])].map(strip);
    return addrs.includes(strip(address)) && Math.round(o.value * 1e8) === sats;
  });
}
export async function verifyTx(network, txid) {
  const tx = await getTx(network, txid);
  return tx && tx.txid === txid ? { ok: true, detail: `${tx.confirmations || 0} confirmation(s)` } : { ok: false, detail: 'not found' };
}
