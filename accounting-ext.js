/* Schoolyar accounting extension — pure functions (no DOM, no storage, no network) for the specialist statements,
   period closing, reconciliation and the account tree. The app keeps the data; this file only computes.
   Entry shape: {no,d,t,st,ty,rev,vb,cl,l:[[accountKey,debit,credit,personId?,memo?]]}; `infoOf(key)` → [code,title,shortTitle?]. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AccountingExt = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const cls = code => Number(String(code)[0]) || 0;
  const inR = (d, f, t) => (!f || String(d) >= f) && (!t || String(d) <= t);
  const title = i => i[2] || i[1];

  /** debit/credit sums per account key for entries inside the range (closing entries optional). */
  function sums(entries, range, withClosing) {
    const f = range && range.from || '', t = range && range.to || '', m = new Map();
    entries.forEach(e => {
      if (!withClosing && e.cl) return;
      if (!inR(e.d, f, t)) return;
      e.l.forEach(z => { const v = m.get(z[0]) || { dr: 0, cr: 0 }; v.dr += Number(z[1]) || 0; v.cr += Number(z[2]) || 0; m.set(z[0], v); });
    });
    return m;
  }
  const net = (entries, upTo) => { const m = new Map(); entries.forEach(e => { if (upTo && String(e.d) > upTo) return; e.l.forEach(z => m.set(z[0], (m.get(z[0]) || 0) + (Number(z[1]) || 0) - (Number(z[2]) || 0))); }); return m; };

  /** Income statement: operating income and expenses of a range (period-closing entries are left out). */
  function incomeStatement(entries, infoOf, range) {
    const income = [], expense = [];
    sums(entries, range, false).forEach((v, k) => {
      const i = infoOf(k), c = cls(i[0]);
      if (c === 4) { const a = v.cr - v.dr; if (a) income.push({ key: k, code: i[0], title: title(i), amount: a }); }
      else if (c === 5) { const a = v.dr - v.cr; if (a) expense.push({ key: k, code: i[0], title: title(i), amount: a }); }
    });
    const by = (a, b) => (a.code < b.code ? -1 : 1);
    income.sort(by); expense.sort(by);
    const ti = income.reduce((a, x) => a + x.amount, 0), te = expense.reduce((a, x) => a + x.amount, 0);
    return { income, expense, totalIncome: ti, totalExpense: te, surplus: ti - te };
  }

  /** Simple balance sheet at a date: assets against liabilities, equity and the not-yet-closed result of the period. */
  function balanceSheet(entries, infoOf, asOf) {
    const n = net(entries, asOf), assets = [], liabilities = [], equity = [];
    let pl = 0;
    n.forEach((v, k) => {
      const i = infoOf(k), c = cls(i[0]);
      if (!v) return;
      if (c === 1) assets.push({ key: k, code: i[0], title: title(i), amount: v });
      else if (c === 2) liabilities.push({ key: k, code: i[0], title: title(i), amount: -v });
      else if (c === 3) equity.push({ key: k, code: i[0], title: title(i), amount: -v });
      else if (c === 4 || c === 5) pl += -v; // income is credit-normal, expense debit-normal → result = credit − debit
    });
    const by = (a, b) => (a.code < b.code ? -1 : 1);
    [assets, liabilities, equity].forEach(a => a.sort(by));
    const ta = assets.reduce((a, x) => a + x.amount, 0), tl = liabilities.reduce((a, x) => a + x.amount, 0), te = equity.reduce((a, x) => a + x.amount, 0);
    return { assets, liabilities, equity, currentResult: pl, totalAssets: ta, totalLiabilities: tl, totalEquity: te, totalRight: tl + te + pl, balanced: ta === tl + te + pl };
  }

  /** Receipts and payments statement: real movement of money per cash / bank account (codes starting with 11). */
  function cashStatement(entries, infoOf, range) {
    const f = range && range.from || '', t = range && range.to || '', m = new Map();
    const get = k => m.get(k) || (m.set(k, { key: k, opening: 0, receipts: 0, payments: 0 }), m.get(k));
    entries.forEach(e => {
      const before = f && String(e.d) < f, within = inR(e.d, f, t);
      if (!before && !within) return;
      e.l.forEach(z => {
        const i = infoOf(z[0]); if (String(i[0]).slice(0, 2) !== '11') return;
        const r = get(z[0]), d = Number(z[1]) || 0, c = Number(z[2]) || 0;
        if (before) r.opening += d - c; else { r.receipts += d; r.payments += c; }
      });
    });
    const rows = [...m.values()].map(r => { const i = infoOf(r.key); return { ...r, code: i[0], title: title(i), closing: r.opening + r.receipts - r.payments }; }).sort((a, b) => (a.code < b.code ? -1 : 1));
    const sum = k => rows.reduce((a, r) => a + r[k], 0);
    return { rows, opening: sum('opening'), receipts: sum('receipts'), payments: sum('payments'), closing: sum('closing') };
  }

  /** Lines of the period-closing entry: every income / expense account is zeroed against «مازاد (کسری) انباشته». */
  function closingLines(entries, infoOf, range, surplusKey) {
    const L = []; let res = 0;
    sums(entries, range, false).forEach((v, k) => {
      const c = cls(infoOf(k)[0]);
      if (c === 4) { const a = v.cr - v.dr; if (a > 0) { L.push([k, a, 0]); res += a; } else if (a < 0) { L.push([k, 0, -a]); res += a; } }
      else if (c === 5) { const a = v.dr - v.cr; if (a > 0) { L.push([k, 0, a]); res -= a; } else if (a < 0) { L.push([k, -a, 0]); res -= a; } }
    });
    if (res > 0) L.push([surplusKey, 0, res]); else if (res < 0) L.push([surplusKey, -res, 0]);
    return L;
  }

  /** Cross-check of the student files against the books. fileRows: [{id,name,net}] (net = payments − refunds in the file);
   *  the books side is income credited (minus debited) per person tag on income accounts. */
  function reconcile(fileRows, entries, isIncomeKey) {
    const book = new Map();
    entries.forEach(e => e.l.forEach(z => { if (z[3] && isIncomeKey(z[0])) book.set(z[3], (book.get(z[3]) || 0) + (Number(z[2]) || 0) - (Number(z[1]) || 0)); }));
    const file = new Map(), names = new Map();
    fileRows.forEach(r => { file.set(r.id, (file.get(r.id) || 0) + (Number(r.net) || 0)); names.set(r.id, r.name); });
    const ids = new Set([...file.keys(), ...book.keys()]), rows = [];
    let ft = 0, bt = 0;
    ids.forEach(id => { const a = file.get(id) || 0, b = book.get(id) || 0; ft += a; bt += b; if (a !== b) rows.push({ id, name: names.get(id) || '', file: a, book: b, diff: a - b }); });
    return { fileTotal: ft, bookTotal: bt, diff: ft - bt, rows, ok: ft === bt && !rows.length };
  }

  /** Which period a date falls in, and whether a document may be dated there. */
  function periodCheck(periods, d) {
    if (!periods || !periods.length) return { ok: true, period: null };
    const p = periods.find(x => inR(d, x.from, x.to));
    if (!p) return { ok: false, reason: 'تاریخ سند در هیچ دورهٔ مالی تعریف‌شده‌ای نیست', period: null };
    if (p.st === 'closed') return { ok: false, reason: 'دورهٔ مالی «' + p.title + '» بسته است', period: p };
    return { ok: true, period: p };
  }
  function validatePeriod(periods, def, selfId) {
    const dt = /^\d{4}\/\d{2}\/\d{2}$/;
    if (!def.title || !String(def.title).trim()) return 'عنوان دوره را وارد کنید';
    if (!dt.test(def.from) || !dt.test(def.to)) return 'تاریخ شروع و پایان را کامل وارد کنید';
    if (def.from > def.to) return 'تاریخ شروع از پایان دیرتر است';
    if ((periods || []).some(p => p.id !== selfId && !(def.to < p.from || def.from > p.to))) return 'این بازه با یک دورهٔ دیگر هم‌پوشانی دارد';
    return '';
  }

  /** Account tree: parent-only nodes + postable leaves + auditor-defined accounts. `levelOf/parentCode/NODES` come from the core. */
  function buildTree(core, leaves) {
    const nodes = new Map();
    Object.keys(core.NODES).forEach(c => nodes.set(c, { code: c, title: core.NODES[c], level: core.levelOf(c), parent: core.parentCode(c), leaf: false }));
    leaves.forEach(l => nodes.set(l.code, { code: l.code, title: l.title, level: core.levelOf(l.code) || 3, parent: l.parent || core.parentCode(l.code), leaf: true, key: l.key, active: l.active !== false, custom: !!l.custom }));
    const list = [...nodes.values()];
    list.forEach(n => { n.children = list.filter(c => c.parent === n.code).sort((a, b) => (a.code < b.code ? -1 : 1)); });
    return { nodes: list, roots: list.filter(n => !n.parent).sort((a, b) => (a.code < b.code ? -1 : 1)), byCode: nodes };
  }
  /** Rolls leaf balances up to every parent (balances: key → net debit − credit). */
  function rollup(tree, balanceOfKey) {
    const memo = new Map();
    const walk = n => { if (memo.has(n.code)) return memo.get(n.code); const v = n.leaf ? (balanceOfKey(n.key) || 0) : n.children.reduce((a, c) => a + walk(c), 0); memo.set(n.code, v); return v; };
    tree.nodes.forEach(walk);
    return memo;
  }
  /** Checks an auditor-defined account before it is saved. */
  function validateAccountDef(tree, def, selfCode) {
    const code = String(def.code || '').trim();
    if (!/^\d{4}$|^\d{6}$/.test(code)) return 'کد باید ۴ رقم (حساب معین) یا ۶ رقم (حساب تفصیلی) باشد';
    if (!String(def.title || '').trim()) return 'عنوان حساب را وارد کنید';
    if (code !== selfCode && tree.byCode.has(code)) return 'این کد قبلاً استفاده شده است';
    const parent = tree.byCode.get(String(def.parent || ''));
    if (!parent) return 'حساب والد پیدا نشد';
    if (parent.leaf) return 'حساب والد دارای گردش است و زیرمجموعه نمی‌پذیرد';
    if (!code.startsWith(parent.code)) return 'کد باید با کد حساب والد شروع شود';
    if (code.length !== (parent.level === 2 ? 4 : parent.level === 3 ? 6 : 0)) return parent.level === 2 ? 'زیر حساب کل، حساب معین ۴ رقمی تعریف می‌شود' : 'زیر حساب معین، حساب تفصیلی ۶ رقمی تعریف می‌شود';
    return '';
  }
  return { sums, net, incomeStatement, balanceSheet, cashStatement, closingLines, reconcile, periodCheck, validatePeriod, buildTree, rollup, validateAccountDef };
});
