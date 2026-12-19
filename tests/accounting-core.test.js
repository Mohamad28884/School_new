const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const A = require('../accounting-core.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Minimal posting helper mirroring jr() of the app: validate, number, store.
function book() {
  const entries = [], codes = {};
  const known = k => !!A.FIXED[k] || /^(a|i|e):./.test(k);
  const jr = (d, t, l, evt) => {
    if (evt) { const dup = entries.find(e => e.ev === evt); if (dup) return dup.no; }
    const L = l.filter(x => x[1] || x[2]);
    if (A.validate(L, known)) return 0;
    const no = entries.reduce((m, e) => Math.max(m, e.no), 0) + 1;
    entries.push({ no, d, t, ev: evt || '', l: L });
    return no;
  };
  const info = k => A.FIXED[k] ? { code: A.FIXED[k][0], title: A.FIXED[k][1] } : { code: A.codeFor(codes, k), title: k.slice(2) };
  return { entries, codes, jr, info, keys: () => [...new Set(['cash', 'bank', ...entries.flatMap(e => e.l.map(z => z[0]))])] };
}

test('codes are stable and independent of order; legacy hint is kept; unique', () => {
  const s = {};
  const a = A.codeFor(s, 'i:شهریه'), b = A.codeFor(s, 'i:ثبت‌نام'), c = A.codeFor(s, 'e:برق');
  assert.deepEqual([a, b, c], ['4101', '4102', '5201']);
  assert.equal(A.codeFor(s, 'i:ثبت‌نام'), b); // asking again never changes it
  assert.equal(A.codeFor(s, 'e:آب', '5201'), '5204'); // hint already used → next free (5202, 5203 and 5299 are reserved for the standard heads)
  assert.equal(A.codeFor({}, 'e:x', '5250'), '5250');
  assert.equal(A.codeFor({}, 'e:x', '5103'), '5201'); // hint inside the payroll group is ignored
  assert.equal(new Set(Object.values(s)).size, Object.keys(s).length);
  assert.equal(A.codeFor(s, 'salary_exp'), '5101');
  assert.equal(A.codeFor(s, 'ins_er'), '5102');
  ['ar', 'salary_pay', 'ins_pay', 'tax_pay', 'oth_pay', 'student_credit'].forEach(k => assert.equal(A.FIXED[k], undefined, k + ' must not exist on the cash basis'));
});

test('validation: no rows, negative, both sides, unknown account, unbalanced are rejected', () => {
  const known = k => !!A.FIXED[k] || /^(a|i|e):./.test(k);
  assert.match(A.validate([], known), /بدون ردیف/);
  assert.match(A.validate([['cash', 0, 0]], known), /بدون ردیف/);
  assert.match(A.validate([['cash', -1, 0], ['i:x', 0, -1]], known), /منفی/);
  assert.match(A.validate([['cash', 5, 5]], known), /همزمان/);
  assert.match(A.validate([['zzz', 5, 0], ['i:x', 0, 5]], known), /نامعتبر/);
  assert.match(A.validate([['cash', 5, 0], ['i:x', 0, 4]], known), /برابر نیست/);
  assert.equal(A.validate([['cash', 5, 0], ['i:x', 0, 5]], known), '');
});

test('full school cycle on the cash basis: opening, receipt, expense, payroll, insurance, tax, transfer — every book agrees', () => {
  const B = book();
  B.jr('1405/07/01', 'افتتاحیه', [['bank', 200000000, 0], ['eq', 0, 200000000]]);
  B.jr('1405/07/10', 'دریافت', [['cash', 10000000, 0, 's1'], ['i:شهریه', 0, 10000000, 's1']], 'rcpt:p1');
  assert.equal(B.jr('1405/07/10', 'دریافت', [['cash', 10000000, 0, 's1'], ['i:شهریه', 0, 10000000, 's1']], 'rcpt:p1'), 2, 'duplicate event must not post again');
  B.jr('1405/08/02', 'هزینه برق', [['e:برق', 5000000, 0], ['bank', 0, 5000000]]);
  B.jr('1405/08/28', 'خالص حقوق', [['salary_exp', 90210000, 0, 'e1'], ['bank', 0, 90210000, 'e1']], 'payroll:p1');
  B.jr('1405/08/29', 'لیست بیمه', [['salary_exp', 6790000, 0, 'e1'], ['ins_er', 22310000, 0, 'e1'], ['bank', 0, 29100000]], 'list:l1');
  B.jr('1405/08/30', 'لیست مالیات', [['salary_exp', 1200000, 0, 'e1'], ['bank', 0, 1200000]], 'list:l2');
  B.jr('1405/09/01', 'انتقال', [['bank', 10000000, 0], ['cash', 0, 10000000]]);
  assert.equal(B.entries.length, 7);
  const tr = A.trial(B.entries, B.keys(), B.info, { from: '1405/09/01', to: '1405/09/30' });
  assert.ok(tr.balanced, 'trial must balance in all three sections');
  const bank = tr.rows.find(r => r.key === 'bank');
  const before = 200000000 - 5000000 - 90210000 - 29100000 - 1200000;
  assert.equal(bank.openDr, before); assert.equal(bank.turnDr, 10000000); assert.equal(bank.closeDr, before + 10000000);
  assert.equal(tr.rows.find(r => r.key === 'i:شهریه').openCr, 10000000);
  // payroll expense = gross (net + employee insurance + tax); employer insurance is separate
  const all = A.trial(B.entries, B.keys(), B.info, {});
  assert.equal(all.rows.find(r => r.key === 'salary_exp').closeDr, 90210000 + 6790000 + 1200000);
  assert.equal(all.rows.find(r => r.key === 'ins_er').closeDr, 22310000);
  all.rows.forEach(r => {
    const code = r.code, nat = A.natureOfCode(code);
    const L = A.ledger(B.entries, r.key, code, {});
    const closing = nat === 'dr' ? r.closeDr - r.closeCr : r.closeCr - r.closeDr;
    assert.equal(L.closing, closing, r.key);
  });
  // person tag: movements of one student / one employee
  const st = A.personRows(B.entries, 's1', B.info, {});
  assert.equal(st.rows.length, 2); assert.equal(st.totDr, 10000000); assert.equal(st.totCr, 10000000);
  assert.equal(A.personRows(B.entries, 'e1', B.info, {}).totDr, 90210000 + 6790000 + 22310000 + 1200000);
  assert.deepEqual(A.reverseLines([['cash', 5, 0, 's1'], ['i:x', 0, 5, 's1']]), [['cash', 0, 5, 's1'], ['i:x', 5, 0, 's1']]);
});

test('ledger: opening balance, date-ordered rows even when posted out of order, running balance, closing', () => {
  const B = book();
  B.jr('1405/08/20', 'دریافت', [['bank', 40, 0], ['i:شهریه', 0, 40]]);
  B.jr('1405/08/02', 'هزینه', [['e:آب', 5, 0], ['bank', 0, 5]]); // posted later, dated earlier
  B.jr('1405/07/01', 'افتتاحیه', [['bank', 100, 0], ['eq', 0, 100]]);
  const full = A.ledger(B.entries, 'bank', '1102', {});
  assert.deepEqual(full.rows.map(r => r.bal), [100, 95, 135]);
  const part = A.ledger(B.entries, 'bank', '1102', { from: '1405/08/10' });
  assert.equal(part.opening, 95); assert.equal(part.closing, 135); assert.equal(part.rows.length, 1);
  const cap = A.ledger(B.entries, 'eq', '3101', {}); // credit-normal account shows a positive balance
  assert.equal(cap.closing, 100);
});

test('trial balance detects an unbalanced book and groups accounts by class and sub-group', () => {
  const B = book();
  B.jr('1405/01/01', 'a', [['bank', 10, 0], ['i:شهریه', 0, 10]]);
  B.jr('1405/01/02', 'b', [['e:برق', 3, 0], ['cash', 0, 3]]);
  const tr = A.trial(B.entries, B.keys(), B.info, {});
  const g = A.grouped(tr);
  assert.deepEqual(g.filter(x => x.type === 'class').map(x => x.title), ['دارایی‌ها', 'درآمدها', 'هزینه‌ها']);
  assert.ok(g.some(x => x.type === 'group' && x.title === A.GROUPS[11]));
  const broken = [{ no: 1, d: '1405/01/01', l: [['bank', 10, 0], ['i:x', 0, 9]] }]; // cannot be created by the app, but a damaged backup could contain it
  assert.equal(A.trial(broken, ['bank', 'i:x'], B.info, {}).balanced, false);
});

test('app integration: stable codes, validated posting, event ids, new reports', () => {
  assert.match(html, /<script src="accounting-core\.js"><\/script>/);
  assert.match(html, /AC\.codeFor\(S\.codes,k,/);
  assert.match(html, /function jr\(d,t,l,ref,evt,opt\)\{[\s\S]{0,330}AC\.validate\(L,jKnown\)/);
  assert.match(html, /st:'final',by:/);
  assert.match(html, /'rcpt:'\+pids\.join/); assert.match(html, /'payroll:'\+x\.id/); assert.match(html, /'list:'\+p\.id/);
  assert.match(html, /function jClaim\(\)\{return 0\}/); assert.match(html, /function jrDel\(\)\{return 0\}/); // cash basis: claims never post
  assert.doesNotMatch(html, /function jInit\(/);
  assert.match(html, /S\.codes\[nk\]=S\.codes\[ok\]/); // renaming a head keeps its code
  assert.match(html, /AC\.trial\(ent,jAccs\(\)/); assert.match(html, /AC\.ledger\(ent,JA/);
  assert.match(html, /مانده ابتدای دوره/);
  ['prepare-mobile.cjs', 'sw.js', 'electron-builder.yml'].forEach(f => assert.match(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), /accounting-core\.js/, f));
});
