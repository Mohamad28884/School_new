const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lic = require('../license-core.cjs');

const DAY = 24 * 60 * 60 * 1000;
const key = lic.stateKey('ABCDEF0123456789');
const T0 = Date.UTC(2026, 0, 10, 8, 0, 0);

function run(copies, now, extra = {}) {
  return lic.merge({ copies, legacy: extra.legacy, now, floor: extra.floor || 0, key });
}
function store(state) { return lic.seal(lic.toStored(state), key); }

test('first run starts a 3 day trial and is not flagged', () => {
  const s = run([null, null, null], T0);
  assert.equal(s.trialActive, true);
  assert.equal(s.rollback, false);
  assert.equal(s.tamper, false);
  assert.equal(s.trialEnd - s.trialStart, 3 * DAY);
});

test('trial ends after 3 days', () => {
  const first = run([null], T0);
  const later = run([store(first)], T0 + 4 * DAY);
  assert.equal(later.trialActive, false);
  assert.equal(lic.statusOf(later, false), 'expired');
});

test('moving the clock back after the trial ended does NOT revive the trial', () => {
  const first = run([null], T0);
  const day4 = run([store(first)], T0 + 4 * DAY);           // expired, app remembers day 4
  const cheat = run([store(day4)], T0 + 1 * DAY);           // user sets the date back to day 1
  assert.equal(cheat.rollback, true);
  assert.equal(cheat.trialActive, false);
  assert.equal(lic.statusOf(cheat, false), 'rollback');
  assert.ok(cheat.effectiveNow >= T0 + 4 * DAY, 'effective time never goes backwards');
});

test('rolled-back clock cannot make an expired license valid again', () => {
  const normal = run([null], T0);
  const lastRun = run([store(normal)], T0 + 400 * DAY);     // license (to) would have ended earlier
  const cheat = run([store(lastRun)], T0 + 100 * DAY);      // "a few months back"
  assert.equal(cheat.rollback, true);
  assert.equal(lic.statusOf(cheat, true), 'rollback');       // even a "valid" code is not accepted while rolled back
  assert.equal(lic.localDay(cheat.effectiveNow), lic.localDay(T0 + 400 * DAY));
});

test('deleting one stored copy does not help: the other copies still remember the latest time', () => {
  const s1 = run([null, null, null], T0);
  const s2 = run([store(s1)], T0 + 10 * DAY);
  const sealed = store(s2);
  const cheat = run([null, sealed, null], T0 + 2 * DAY);    // file 1 and registry deleted, file 2 kept
  assert.equal(cheat.rollback, true);
  const cheat2 = run([null, null, sealed], T0 + 2 * DAY);   // only registry kept
  assert.equal(cheat2.rollback, true);
});

test('file-time floor catches a rollback even when the app was not running in between', () => {
  const s1 = run([null], T0);
  const stored = store(s1);
  // The app last ran on T0, then the clock was set 20 days back... and system/temp files show a newer real time.
  const floor = T0 + 40 * DAY;
  const cheat = run([stored], T0 - 20 * DAY + 41 * DAY - 41 * DAY + DAY, { floor });
  assert.equal(cheat.rollback, true);
  assert.ok(cheat.effectiveNow >= floor);
});

test('small manual corrections and time-zone differences never lock a legitimate user', () => {
  const s1 = run([null], T0);
  const stored = store(s1);
  assert.equal(run([stored], T0 - 5 * 60 * 1000).rollback, false);              // 5 minutes back
  assert.equal(run([stored], T0 + 10 * DAY, { floor: T0 + 10 * DAY - 4 * 3600 * 1000 }).rollback, false);
  assert.equal(run([stored], T0 + 10 * DAY, { floor: T0 + 10 * DAY + 5 * 3600 * 1000 }).rollback, false); // 5 h future file stamp
});

test('after the clock is corrected the lock clears by itself', () => {
  const s1 = run([null], T0);
  const day2 = run([store(s1)], T0 + 2 * DAY);
  assert.equal(run([store(day2)], T0 + 1 * DAY).rollback, true);
  assert.equal(run([store(day2)], T0 + 2 * DAY + 60 * 1000).rollback, false);
});

test('edited or forged state is detected and never grants a new trial', () => {
  const s1 = run([null], T0);
  const sealed = store(s1);
  const forged = sealed.replace(/^[^.]+/, m => Buffer.from(JSON.stringify({ v: 2, trialStart: T0 + 9 * DAY, lastSeen: 1 }), 'utf8').toString('base64url'));
  const r = run([forged], T0 + 30 * DAY);
  assert.equal(r.tamper, true);
  assert.equal(r.trialStart, 0);
  assert.equal(r.trialActive, false);
  assert.equal(lic.statusOf(r, false), 'expired');
});

test('a forged copy next to a good copy is ignored (the good one wins)', () => {
  const s1 = run([null], T0);
  const good = store(s1);
  const r = run(['garbage.value', good], T0 + 4 * DAY);
  assert.equal(r.tamper, true);
  assert.equal(r.trialStart, s1.trialStart);
  assert.equal(r.trialActive, false);
});

test('state written with another device id is rejected', () => {
  const other = lic.stateKey('OTHER-DEVICE');
  const foreign = lic.seal({ v: 2, trialStart: T0, lastSeen: T0 }, other);
  const r = run([foreign], T0 + DAY);
  assert.equal(r.tamper, true);
  assert.equal(r.trialActive, false);
});

test('main process and UI use the trusted clock and the new messages', () => {
  const root = path.join(__dirname, '..');
  const main = fs.readFileSync(path.join(root, 'electron-main.cjs'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(main, /require\('\.\/license-core\.cjs'\)/);
  assert.match(main, /lic\.localDay\(getState\(\)\.effectiveNow\)/);
  assert.match(main, /clockFloor/);
  assert.match(app, /verifySchoolLicense\(code,deviceId,nowMs\)/);
  assert.match(app, /st\.rollback\)\{showLicenseLock\(rollbackMessage\(st\),\{rollback:true\}\)/);
  assert.match(app, /function rollbackMessage\(st\)\{const when=st&&st\.lastSeen\?dateOnlyToJalali\(st\.lastSeen\):''/);
  assert.match(app, /function dateOnlyToJalali\(ms\).*return fd\(ds\(g2j\(d\.getFullYear\(\),d\.getMonth\(\)\+1,d\.getDate\(\)\)\)\)\}/);
  // 2.3.0: the clock is checked before login/registration, so a rolled-back date can never lead to a new account being created
  assert.ok(app.indexOf('await rollbackPreGate();') < app.indexOf('await HX.gate();'));
  assert.match(app, /window\.__dbHas\?ov\(/);
  assert.match(app, /\/api\/acc\/load/);
  assert.match(app, /اشتراک شما به پایان رسیده است، لطفاً برای تهیه کد فعال‌سازی جدید/);
  assert.match(app, /تیم پشتیبانی نرم افزار ارسال نمایید تا کد فعال‌سازی برای شما تولید و ارسال گردد/);
  assert.match(app, /lock-contact/);
  assert.match(app, /https:\/\/ble\.ir\/'\+CONTACT\.bale/);
  const builder = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  assert.match(builder, /license-core\.cjs/);
});
