#!/usr/bin/env node
'use strict';
// Read-only ledger lookup. Exact recorded IDs and incidental mentions are distinct.
const fs = require('node:fs');
const path = require('node:path');
function normalize(text) { return String(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); }
function lookup(ledger, { id = null, prefix = null, terms = [] } = {}) {
  const cycles = ledger.cycles || [], sources = Object.entries(ledger.sources || {});
  // Some older cycles point to a ledger key, not to the bare post ID.
  // An underscore or dash can be part of the Instagram shortcode itself.
  const byKey = id ? sources.filter(([key,value]) => {
    if (key === id) return true;
    const fromUrl = postId(value?.url);
    if (fromUrl) return fromUrl === id;
    const legacy = /^(?:tt-route|tt|tiktok|ig|ins|instagram|xhs|xiaohongshu)[_:/-](.+)$/.exec(key);
    return legacy?.[1] === id;
  }) : [];
  const exactKeys = new Set(byKey.map(([key]) => key));
  const byRecordedId = id ? cycles.filter(c => (c.source_ids || []).some(x =>
    String(x) === id || exactKeys.has(String(x)))) : [];
  const byAudio = id ? sources.filter(([, value]) => value.audio_id != null && String(value.audio_id) === id) : [];
  const nodeAudio = id ? cycles.flatMap(c => (c.nodes || []).filter(n => n.visible_basis?.audio_id != null && String(n.visible_basis.audio_id) === id).map(n => ({ cycle_id: c.cycle_id, node_id: n.node_id, url: n.visible_basis.url || null, audio_id: n.visible_basis.audio_id, audio_heard: n.visible_basis.audio_heard ?? null }))) : [];
  const words = terms.filter(Boolean).map(String);
  const mentioned = cycles.filter(c => {
    if (byRecordedId.includes(c)) return false;
    const text = JSON.stringify(c);
    return (id && text.includes(id)) || (prefix && text.includes(prefix)) || words.some(w => text.toLowerCase().includes(w.toLowerCase()) || (normalize(w).length >= 4 && normalize(text).includes(normalize(w))));
  });
  const record = c => ({ cycle_id: c.cycle_id, label: c.chain_label, recorded_source_ids: c.source_ids || [], artifact_directory: c.artifact_directory || null });
  return {
    query: { id, prefix, terms: words },
    exact_recorded_source_id_hits: byRecordedId.map(record),
    exact_source_key_hits: byKey.map(([key, value]) => ({ key, url: value.url || null, decision: value.decision || null })),
    exact_audio_id_hits: [
      ...byAudio.map(([key, value]) => ({ record_type: 'source_record', key, url: value.url || null, audio_id: value.audio_id, audio_heard: value.audio_heard ?? null })),
      ...nodeAudio.map(n => ({ record_type: 'node_record', ...n }))
    ],
    audio_boundary: 'A recorded audio ID does not establish its pool was opened, its audio was heard, or all reuses share a gameplay. Multiple records are not independent sources.',
    mention_or_alias_only_count: mentioned.length,
    mention_or_alias_only_latest: mentioned.slice(-10).map(record),
    interpretation: 'Only ledger declarations are checked. No hit means not found in these records, not proof it was never visible. An unopened candidate/preload/alias mention is not an opened original. Source-key-only hits require inspecting its actual record. Same action, reward, audio identity and user-authorized new questions still need content judgment. Exact IDs remain case-sensitive.'
  };
}
// Only root-level declarations identify a recorded work. Profile grids and quoted
// URLs are searchable as mentions. A recorded URL does not certify a successful view.
function postId(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  if (!['https:', 'http:'].includes(u.protocol)) return null;
  const host = u.hostname.replace(/^(www|m)\./, '');
  const path = u.pathname;
  if (host === 'xiaohongshu.com')
    return path.match(/^\/(?:explore|red_video|search_result|discovery\/item|user\/profile\/[^/]+)\/([a-f0-9]{24})\/?$/i)?.[1] || null;
  if (host === 'tiktok.com')
    return path.match(/^\/@[^/]+\/(?:video|photo)\/(\d+)\/?$/)?.[1] || null;
  if (host === 'instagram.com')
    return path.match(/^\/(?:[^/]+\/)?(?:p|reels?|tv)\/([\w-]+)\/?$/)?.[1] || null;
  return null;
}
function readLedger(file) {
  const data = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  if (!/\.(ndjson|jsonl)$/i.test(file)) return JSON.parse(data);
  const cycles = [];
  for (const [index,line] of data.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let row;
    try { row = JSON.parse(line); } catch { throw Error('Invalid ledger JSON on line ' + (index + 1)); }
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw Error('Expected a ledger object on line ' + (index + 1));
    const declared = Array.isArray(row.source_ids) ? row.source_ids : [];
    // Different runs used link, href and u. "source" may point at a parent.
    const links = [row.url, row.u, row.link, row.href].map(postId).filter(Boolean);
    const source = postId(row.source);
    if (source && source === String(row.id)) links.push(source);
    const ids = [...declared, row.note_id, row.post_id, row.video_id, ...links]
      .filter(x => (typeof x === 'string' && x.length > 0) || Number.isSafeInteger(x)).map(String);
    cycles.push({cycle_id: row.cycle_id || row.id || row.node || 'line-' + (index+1),
      chain_label: row.chain_label || row.author || row.creator || row.name || row.kind || null,
      source_ids: [...new Set(ids)], artifact_directory: row.artifact_directory,
      nodes: row.nodes, original: row});
  }
  return {cycles};
}
function main(argv) {
  const args = { terms: [] };
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i + 1]) throw Error('Use --ledger ABS [--id COMPLETE_ID] [--prefix VISIBLE_PREFIX] [--term ALIAS]');
    if (argv[i] === '--term') args.terms.push(argv[i + 1]);
    else if (argv[i] === '--id') args.id = argv[i + 1];
    else if (argv[i] === '--prefix') args.prefix = argv[i + 1];
    else if (argv[i] === '--ledger') args.ledger = argv[i + 1];
    else throw Error('Unknown flag: ' + argv[i]);
  }
  if (!args.ledger || !path.isAbsolute(args.ledger) || !(args.id || args.prefix || args.terms.length)) throw Error('An absolute ledger and visible ID/prefix/term are required');
  const ledger = readLedger(args.ledger);
  console.log(JSON.stringify(lookup(ledger, args), null, 2));
}
module.exports = { lookup, normalize, readLedger, postId };
if (require.main === module) { try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; } }
