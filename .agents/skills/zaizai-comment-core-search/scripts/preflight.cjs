#!/usr/bin/env node
'use strict';
// Local file/time guard only. This does not operate a browser or prove comprehension.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const skillRoot = path.resolve(__dirname, '..');
const skillFile = path.join(skillRoot, 'SKILL.md');
const END = '<!-- END-OF-SKILL: zaizai-comment-core-search -->';
const json = p => JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
const sha = p => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const stableSha = v => crypto.createHash('sha256').update(JSON.stringify(v)).digest('hex');
const requiredUnderstanding = ['root_and_audience', 'effective_gates', 'comment_promotion', 'like_scope', 'window_and_next_step', 'browser_qa'];

function flags(argv) {
  const result = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!argv[i].startsWith('--') || !argv[i + 1] || argv[i + 1].startsWith('--')) throw Error('Flags require --name value pairs');
    result[argv[i].slice(2)] = argv[i + 1];
  }
  return result;
}
function file(p, label) {
  if (!p || !path.isAbsolute(p) || !fs.statSync(p, { throwIfNoEntry: false })?.isFile()) throw Error(label + ' must name an existing absolute file');
  return path.resolve(p);
}
function within(base, candidate) {
  const relative = path.relative(base, candidate);
  return relative !== '' && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative);
}
// A receipt or a stop request belongs to exactly one run, including legacy nested sessions.
function runSession(configPath, config) {
  const target = file(config.paths?.active_session, 'active_session');
  const base = fs.realpathSync(path.resolve(config.project_root, 'outputs'));
  const dir = path.dirname(fs.realpathSync(file(configPath, 'config')));
  if (!within(base, dir) || !within(dir, fs.realpathSync(target)) ||
      path.basename(target) !== 'session.json' || fs.lstatSync(target).isSymbolicLink()) {
    throw Error('Use session.json inside the same run directory as its config below project outputs');
  }
  return target;
}
function snapshot(configPath, clock = new Date()) {
  configPath = file(configPath, 'config');
  const config = json(configPath);
  if (config.schema_version !== 'zaizai-search-current-v1') throw Error('Unsupported config schema');
  if (!config.instruction_revision || !config.latest_user_rules?.length) throw Error('Current user revision and rules are required');
  if (!config.project_root || !path.isAbsolute(config.project_root)) throw Error('Absolute project_root required');
  if (!config.root || !config.audience || !config.gates || !config.window || !config.paths) throw Error('Current search inputs are incomplete');
  const names = ['ledger', 'continuation', 'active_session', 'library', 'market', 'test_card'];
  for (const key of names) file(config.paths[key], key);
  const qaPath = file(config.paths.qa || path.resolve(skillRoot, '../../..', 'docs/QA.md'), 'qa');
  const qaText = fs.readFileSync(qaPath, 'utf8');
  const defaultModulePath = path.resolve(skillRoot, '../../..', 'docs/research/SEARCH_MODULE.md');
  const modulePath = config.paths.search_module || config.search_module_version || fs.existsSync(defaultModulePath)
    ? file(config.paths.search_module || defaultModulePath, 'search_module')
    : null;
  const moduleText = modulePath ? fs.readFileSync(modulePath, 'utf8') : null;
  const referenceFiles = ['comments.md', 'browser.md', 'production.md', 'local-context.md'].map(n => path.join(skillRoot, 'references', n));
  const hashes = {};
  for (const p of [skillFile, __filename, path.join(__dirname, 'check-source.cjs'), configPath, config.paths.market, config.paths.test_card, qaPath, ...referenceFiles]) hashes[path.resolve(p)] = sha(p);
  if (modulePath) hashes[modulePath] = sha(modulePath);
  const text = fs.readFileSync(skillFile, 'utf8');
  if (!text.trimEnd().endsWith(END)) throw Error('Full Skill end marker missing');
  if (!Number.isFinite(clock.getTime())) throw Error('Invalid current clock');
  const reasons = [];
  if (config.phase !== 'searching') reasons.push('Current phase is ' + config.phase + ', not searching');
  const start = new Date(config.window.start_utc), end = new Date(config.window.end_utc);
  if (config.window.unbounded === true) {
    const authorization = config.authorization;
    if (!config.window.start_utc || !Number.isFinite(start.getTime()) || config.window.end_utc !== null || authorization?.duration_mode !== 'unbounded' || typeof authorization.latest_instruction !== 'string' || !authorization.latest_instruction.trim() || !config.latest_user_rules.includes(authorization.latest_instruction)) reasons.push('Explicit current unbounded authorization required');
    if (clock < start) reasons.push('Search window has not started');
  } else if (!config.window.start_utc || !config.window.end_utc || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) reasons.push('Search window is not fixed and valid');
  else {
    if (clock < start) reasons.push('Search window has not started');
    if (clock >= end) reasons.push('Search deadline reached: audit and close only');
  }
  const session = json(runSession(configPath, config));
  if (config.phase === 'searching') {
    if (session.actual_completed === true) reasons.push('Session already completed');
    if (session.state !== 'searching') reasons.push('Active session is not searching');
    const sameInstant = (a,b) => a == null || b == null ? a === b :
      new Date(a).getTime() === new Date(b).getTime();
    const sw = session.window;
    if (!sameInstant(sw?.start_utc, config.window.start_utc) ||
        !sameInstant(sw?.end_utc, config.window.end_utc) ||
        (sw?.unbounded !== undefined && sw.unbounded !== (config.window.unbounded === true)))
      reasons.push('Config/session window mismatch');
    if (session.instruction_revision !== config.instruction_revision) reasons.push('Config/session instruction revision mismatch');
  }
  return { config, skill_text: text, qa_text: qaText, qa_path: qaPath, search_module_path: modulePath, search_module_text: moduleText, hashes, fingerprint: stableSha(hashes), checked_at_utc: clock.toISOString(), can_search: reasons.length === 0, reasons };
}
function ack(configPath, understandingPath, receiptPath, invocation, clock = new Date()) {
  if (!invocation?.trim()) throw Error('A new invocation identifier is required for each start/resume');
  const snap = snapshot(configPath, clock);
  const understanding = json(file(understandingPath, 'understanding'));
  for (const field of requiredUnderstanding) if (typeof understanding[field] !== 'string' || !understanding[field].trim()) throw Error('Missing understanding: ' + field);
  if (understanding.full_skill_read !== true || understanding.qa_read !== true || understanding.end_marker !== END || understanding.fingerprint !== snap.fingerprint) throw Error('Read full Skill/Q&A/current config, then acknowledge the exact inspected fingerprint and end marker');
  const target = path.resolve(receiptPath);
  const outputRoot = path.join(snap.config.project_root, 'outputs');
  if (!within(outputRoot, target) || !/receipt[^/\\]*\.json$/i.test(target)) throw Error('Receipt must be a receipt*.json file below project outputs');
  const protectedFiles = [configPath, understandingPath, skillFile, __filename, ...Object.values(snap.config.paths)].map(p => path.resolve(p));
  if (protectedFiles.includes(target) || target === snap.search_module_path) throw Error('Receipt cannot overwrite input files');
  const receipt = {
    schema_version: 'zaizai-skill-read-receipt-v1', invocation, read_at_utc: clock.toISOString(),
    skill_path: skillFile, config_path: path.resolve(configPath), instruction_revision: snap.config.instruction_revision,
    fingerprint: snap.fingerprint, hashes: snap.hashes, understanding,
    limitation: 'Records the operator acknowledgment and current file fingerprints; does not prove semantic comprehension or browser execution.'
  };
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx' });
  if (snap.can_search) {
    const activePath = snap.config.paths.active_session;
    const active = json(activePath);
    active.skill_read_receipts = [...new Set([...(active.skill_read_receipts || []), target])];
    active.last_skill_read_receipt = target;
    fs.writeFileSync(activePath, JSON.stringify(active, null, 2) + '\n');
  }
  return { receipt_path: target, fingerprint: snap.fingerprint, can_search: snap.can_search, reasons: snap.reasons };
}
function verify(configPath, receiptPath, invocation, clock = new Date()) {
  const snap = snapshot(configPath, clock);
  const receipt = json(file(receiptPath, 'receipt'));
  if (!invocation || receipt.invocation !== invocation) throw Error('Receipt belongs to a different start/resume invocation');
  if (receipt.schema_version !== 'zaizai-skill-read-receipt-v1' || receipt.fingerprint !== snap.fingerprint) throw Error('Skill/config/protocol changed: read again and renew receipt');
  if (receipt.config_path !== path.resolve(configPath) || receipt.skill_path !== skillFile) throw Error('Receipt is bound to different files');
  const readAt = new Date(receipt.read_at_utc);
  if (!Number.isFinite(readAt.getTime()) || readAt > clock) throw Error('Invalid receipt time');
  if (!snap.can_search) throw Error(snap.reasons.join('; '));
  const active = json(snap.config.paths.active_session);
  if (active.last_skill_read_receipt !== path.resolve(receiptPath))
    throw Error('Receipt is not the latest acknowledgment registered in this session');
  return { can_search: true, invocation, checked_at_utc: clock.toISOString(), deadline_utc: snap.config.window.end_utc, fingerprint: snap.fingerprint };
}
// Pausing and closing never extend the window or grant an account action.
function stopRun(configPath, mode, clock = new Date()) {
  if (mode !== 'pause' && mode !== 'close') throw Error('Expected pause or close');
  const config = json(file(configPath,'config'));
  if (config.schema_version!=='zaizai-search-current-v1') throw Error('Unsupported config schema');
  const target = runSession(configPath, config);
  const active = json(target);
  if (active.instruction_revision !== config.instruction_revision) throw Error('Config/session instruction revision mismatch');
  if (active.actual_completed || !['searching','paused'].includes(active.state))
    throw Error('Only an active or paused session can be stopped');
  active.last_skill_read_receipt = null;
  active.state = mode==='close' ? 'closed' : 'paused';
  active.actual_completed = mode==='close';
  active.state_changed_at_utc = clock.toISOString();
  const tmp = target+'.'+crypto.randomUUID()+'.tmp';
  fs.writeFileSync(tmp, JSON.stringify(active,null,2)+'\n', {flag:'wx'});
  fs.renameSync(tmp,target);
  return {can_search:false,state:active.state,actual_completed:active.actual_completed};
}
function main(argv) {
  const command = argv[0], args = flags(argv.slice(1));
  if (args.config && (command === 'pause' || command === 'close')) {
    console.log(JSON.stringify(stopRun(args.config,command),null,2));
    return;
  }
  if (!args.config || !['inspect', 'ack', 'verify'].includes(command)) throw Error('Usage: preflight.cjs (inspect|pause|close) --config ABS | ack --config ABS --understanding ABS --receipt ABS --invocation ID | verify --config ABS --receipt ABS --invocation ID');
  if (command === 'inspect') {
    const snap = snapshot(args.config);
    console.log(snap.skill_text);
    if (snap.search_module_text) console.log('\nSEARCH MODULE\n' + snap.search_module_text);
    console.log('\nPROJECT Q&A\n' + snap.qa_text);
    console.log('\nCURRENT CONFIG\n' + JSON.stringify(snap.config, null, 2));
    const { config, skill_text, search_module_text, qa_text, ...result } = snap;
    console.log('\nINSPECTION\n' + JSON.stringify(result, null, 2));
  } else if (command === 'ack') console.log(JSON.stringify(ack(args.config, args.understanding, args.receipt, args.invocation), null, 2));
  else console.log(JSON.stringify(verify(args.config, args.receipt, args.invocation), null, 2));
}
module.exports = { snapshot, ack, verify, stopRun, END, requiredUnderstanding };
if (require.main === module) { try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; } }
