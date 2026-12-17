const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html');

test('2.3.1: window starts maximised with its title bar; F11 cannot hide it', () => {
  const m = read('electron-main.cjs');
  assert.match(m, /win\.maximize\(\)/); assert.match(m, /fullscreen:false/); assert.match(m, /enter-full-screen/);
});
test('2.3.1: dialog close button is the red Windows pattern', () => {
  assert.match(html, /\.hxmd \.mx\{background:#e81123!important;color:#fff!important/);
});
test('2.3.1: claim / expense fields look like the parent-message fields', () => {
  assert.match(html, /#t_tx \.fb\{background:#e5ece3!important;border:1px solid #b3c9ba!important\}/);
  assert.match(html, /#t_tx \.fb input,[^{]*\{background:#fff!important\}/);
});
test('2.3.1: cartable is one table of consecutive rows, no tabs, document view has no accounting section', () => {
  assert.doesNotMatch(html, /carttab|cartTab/);
  assert.match(html, /<table class="msT cartT">/);
  const view = html.slice(html.indexOf('function cartView(id){'), html.indexOf('function cartApprove(id){'));
  assert.doesNotMatch(view, /ثبت حسابداری|jtab|journalLines|بدهکار/);
  assert.match(view, /class="cartDoc"/);
});
test('2.3.1: nothing is printed under the payslip table except the signatures', () => {
  assert.doesNotMatch(html, /جمع مشمول بیمه: '\+money\(x\.insuredBase/);
  assert.doesNotMatch(html, /شماره سند حقوق:/); assert.doesNotMatch(html, /سهم بیمه کارفرما: \$\{money/);
});
test('2.3.1: journal search input is white; ledger and journal show line-level descriptions so 5101 and 5102 never blend', () => {
  assert.match(html, /#t_reports #jq\{background:#fff!important\}/);
  assert.match(html, /x\.memo\|\|x\.e\.t/);
  assert.match(html, /سهم کارفرما و بیمهٔ بیکاری — /); assert.match(html, /سهم بیمهٔ کارمند \(جزو هزینه حقوق\) — /);
  const A = require('../accounting-core.js');
  const S = {}, E = [{ no: 1, d: '1405/09/02', t: 'پرداخت بیمه', l: [['salary_exp', 7, 0, 'e1', 'سهم کارمند'], ['ins_er', 22, 0, 'e1', 'سهم کارفرما'], ['bank', 0, 29]] }];
  const a = A.ledger(E, 'salary_exp', A.codeFor(S, 'salary_exp'), {}), b = A.ledger(E, 'ins_er', A.codeFor(S, 'ins_er'), {});
  assert.equal(A.codeFor(S, 'salary_exp'), '5101'); assert.equal(A.codeFor(S, 'ins_er'), '5102');
  assert.deepEqual([a.totDr, b.totDr], [7, 22]); assert.equal(a.rows[0].memo, 'سهم کارمند'); assert.equal(b.rows[0].memo, 'سهم کارفرما');
  assert.equal(A.validate(E[0].l, k => !!A.FIXED[k] || /^(a|i|e):./.test(k) || k === 'bank'), '');
});
test('2.3.1: backups carry app version, data-structure id and accounting version; old files are refused before anything changes', () => {
  assert.match(html, /SCHEMA_ID='MADRASEYAR-DATA-3',ACCT_VER=3/);
  assert.match(html, /app:'MADRASEYAR',v:3,appVer:APP_VER,schema:mt\.schema,acct:mt\.acct/);
  assert.match(html, /const bad=backupIncompat\(o\);if\(bad\)return incompatDlg\(bad\)/);
  assert.ok(html.indexOf('backupIncompat(o)') < html.indexOf('restoreWizard(d)'));
});
test('2.3.1: "restore to before the last restore" is gone (button, handler, snapshot code, help texts)', () => {
  assert.doesNotMatch(html, /undors|undoRestore|ms_prerestore|بازگردانی به قبل از آخرین بازیابی/);
  assert.doesNotMatch(read('setia-guide.js'), /بازگردانی به قبل از آخرین بازیابی/);
});
