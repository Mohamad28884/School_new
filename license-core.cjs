'use strict';
/*
 * License clock protection (pure logic, no Electron).
 * The system clock is never trusted on its own. The app keeps the latest time it has ever seen in several
 * signed copies (file, second file, registry) and also looks at the newest modification time of app-owned
 * and temp files ("floor"). If the system clock is earlier than that, the app is locked until the clock is fixed.
 * Moving the date backwards can therefore never revive an expired trial or subscription.
 */
const crypto = require('node:crypto');

const TRIAL_MS = 3 * 24 * 60 * 60 * 1000;
const SEEN_TOLERANCE_MS = 10 * 60 * 1000;      // small manual clock corrections are fine
const FLOOR_TOLERANCE_MS = 36 * 60 * 60 * 1000; // file times are only a rough lower bound of "now"

function stateKey(hardwareId) {
  return crypto.createHash('sha256').update('schoolyar-license-state|v2|' + String(hardwareId || '')).digest();
}

function seal(data, key) {
  const body = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const mac = crypto.createHmac('sha256', key).update(body).digest('base64url');
  return body + '.' + mac;
}

function unseal(text, key) {
  try {
    const parts = String(text || '').trim().split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return { ok: false };
    const expected = crypto.createHmac('sha256', key).update(parts[0]).digest();
    const given = Buffer.from(parts[1], 'base64url');
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return { ok: false };
    const data = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return data && typeof data === 'object' ? { ok: true, data } : { ok: false };
  } catch (_) { return { ok: false }; }
}

const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

/**
 * copies: array of sealed strings / legacy objects / null (missing).
 * legacy: optional unsigned values from old versions { trialStart, lastSeen }.
 */
function merge({ copies, legacy, now, floor, key }) {
  const valid = [];
  let bad = 0;
  (copies || []).forEach(c => {
    if (c == null || c === '') return;
    if (typeof c === 'object') { valid.push(c); return; } // v1 plain JSON file, migrated on next write
    const r = unseal(c, key);
    if (r.ok) valid.push(r.data); else bad++;
  });
  const lg = legacy || {};
  const seen = Math.max(0, ...valid.map(v => num(v.lastSeen)), num(lg.lastSeen));
  const starts = valid.map(v => num(v.trialStart)).concat([num(lg.trialStart)]).filter(Boolean);
  const hadAnything = valid.length > 0 || starts.length > 0;
  let trialStart = starts.length ? Math.min(...starts) : 0;
  if (!hadAnything && bad === 0) trialStart = now;     // genuine first run
  // bad copies and nothing valid left -> somebody edited the state: no new trial is granted (trialStart stays 0)
  const pick = k => { const v = valid.slice().reverse().find(x => x[k]); return v ? v[k] : ''; };
  const floorTs = num(floor);
  const rollbackBySeen = seen > 0 && now < seen - SEEN_TOLERANCE_MS;
  const rollbackByFloor = floorTs > 0 && now < floorTs - FLOOR_TOLERANCE_MS;
  const rollback = rollbackBySeen || rollbackByFloor;
  const effectiveNow = Math.max(now, seen, rollbackByFloor ? floorTs : 0);
  const trialEnd = trialStart ? trialStart + TRIAL_MS : 0;
  return {
    trialStart, trialEnd, lastSeen: effectiveNow, effectiveNow,
    rollback, tamper: bad > 0, trialActive: !!trialStart && effectiveNow < trialEnd,
    licenseCode: pick('licenseCode'), lastNoticeDate: pick('lastNoticeDate')
  };
}

function toStored(state) {
  return { v: 2, trialStart: state.trialStart, lastSeen: state.lastSeen, licenseCode: state.licenseCode || '', lastNoticeDate: state.lastNoticeDate || '' };
}

function localDay(ms) {
  const d = new Date(ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/** Status shown to the UI. payloadOk = signed code is valid for this device on the trusted date. */
function statusOf(state, payloadOk) {
  if (state.rollback) return 'rollback';
  if (payloadOk) return 'licensed';
  if (state.trialActive) return 'trial';
  return 'expired';
}

module.exports = { TRIAL_MS, SEEN_TOLERANCE_MS, FLOOR_TOLERANCE_MS, stateKey, seal, unseal, merge, toStored, localDay, statusOf };
