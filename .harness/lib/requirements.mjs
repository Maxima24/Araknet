// The event's hard requirements, declared in event.json → requirements. Types:
//   url             { key }                     public https URL in evidence/links.json, reachable
//   onchain_tx      { chain, network }          ids in evidence/onchain.json[<id>], verified independently
//   code_reference  { pattern, dirs? }          regex found in shipped product code
//   file            { path }                    file exists in the repo
//   attestation     { key }                     human-signed in evidence/attestations.json
import { EVENT, PASS, FAIL, PENDING, result, exists, read, readJson, walk, isTestFile, productDirs } from './util.mjs';

const ALWAYS = [
  { id: 'registered', type: 'attestation', key: 'registered', label: 'registered on the platform' },
  { id: 'reviewed_by_human', type: 'attestation', key: 'reviewed_by_human', label: 'human reviewed the final entry' },
];

export async function requirements({ fast }) {
  const reqs = [...(EVENT?.requirements || []), ...ALWAYS.filter((a) => !(EVENT?.requirements || []).some((r) => r.key === a.key))];
  const out = [];
  for (const r of reqs) {
    const name = `event: ${r.label || r.id}`;
    try { out.push([name, await one(r, fast)]); } catch (e) { out.push([name, result(FAIL, e.message)]); }
  }
  return out;
}

async function one(r, fast) {
  switch (r.type) {
    case 'url': {
      const u = readJson('evidence/links.json', {})[r.key];
      if (!u) return result(PENDING, `evidence/links.json has no ${r.key}`);
      if (!/^https:\/\//.test(u) || /localhost|127\.0\.0\.1|0\.0\.0\.0|\.local\b/.test(u)) return result(FAIL, `${r.key} must be a public https URL: ${u}`);
      if (fast) return result(PENDING, 'reachability checked in the full run');
      try { const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(15000) }); return res.ok ? result(PASS, u) : result(FAIL, `${u} → HTTP ${res.status}`); }
      catch (e) { return result(FAIL, `${u} → ${e.message}`); }
    }
    case 'onchain_tx': {
      const ids = readJson('evidence/onchain.json', {})[r.id] || [];
      if (!ids.length) return result(PENDING, `no transaction ids under "${r.id}" in evidence/onchain.json yet`);
      if (fast) return result(PENDING, `${ids.length} recorded; verified on chain in the full run`);
      const chain = await import(new URL(`./chains/${r.chain}.mjs`, import.meta.url).href);
      const bad = [];
      for (const id of ids) { const v = await chain.verifyTx(r.network, id); if (!v.ok) bad.push(`${id}: ${v.detail}`); }
      return bad.length ? result(FAIL, bad.join('\n      ')) : result(PASS, `${ids.length} transaction(s) confirmed on ${r.chain} ${r.network} by an independent node`);
    }
    case 'code_reference': {
      const re = new RegExp(r.pattern, 'i');
      const files = (r.dirs || productDirs()).flatMap(walk).filter((f) => !isTestFile(f) && !f.endsWith('.gitkeep'));
      const hit = files.find((f) => { try { return re.test(read(f)); } catch { return false; } });
      return hit ? result(PASS, `found in ${hit}`) : result(PENDING, `no match for /${r.pattern}/ in product code yet`);
    }
    case 'file':
      return exists(r.path) ? result(PASS, r.path) : result(PENDING, `${r.path} not there yet`);
    case 'attestation': {
      const a = readJson('evidence/attestations.json', {})[r.key];
      return a && a.by && a.date ? result(PASS, `${a.by}, ${a.date}`) : result(PENDING, `human has not attested "${r.key}" in evidence/attestations.json`);
    }
    default:
      return result(FAIL, `unknown requirement type "${r.type}" in event.json`);
  }
}
