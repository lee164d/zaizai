'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const hashes = require('./hashes.json');

// Read a fresh copy for each caller. A daily run cannot change the baseline
// by attaching its own statuses to returned records.
function snapshot(name) {
  const data = JSON.parse(readFileSync(join(__dirname, name), 'utf8'));
  const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex');
  if (hashes[name] !== digest) throw new Error('V1 快照校验不符，请核对 ' + name);
  return data;
}

module.exports = {
  loadPool: () => snapshot('v1.json'),
  loadAudit: () => snapshot('audit-2026-12-19.json')
};
