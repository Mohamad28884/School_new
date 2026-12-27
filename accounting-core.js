/* Schoolyar accounting core — pure functions shared by Windows, Android and web (no DOM, no storage, no network).
   Responsibilities: stable account codes + hierarchy, entry validation, date-ordered books, ledger and trial balance with
   opening balances. The app keeps the data (S.jr entries: {id,no,d,t,ref,l:[[accountKey,debit,credit]]}); this file only computes. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AccountingCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Account classes (first digit) and sub-groups (first two digits). Titles are what a non-accountant sees in reports.
  const CLASSES = {
    1: { title: 'دارایی‌ها', nature: 'dr' },
    2: { title: 'بدهی‌ها', nature: 'cr' },
    3: { title: 'حقوق مالکانه', nature: 'cr' },
    4: { title: 'درآمدها', nature: 'cr' },
    5: { title: 'هزینه‌ها', nature: 'dr' }
  };
  const GROUPS = {
    11: 'دارایی‌های جاری (صندوق و بانک‌ها)',
    21: 'بدهی‌های جاری',
    31: 'سرمایه و مازاد انباشته',
    41: 'درآمدهای مدرسه',
    51: 'هزینه‌های حقوق و دستمزد',
    52: 'هزینه‌های عمومی'
  };

  // System accounts: key → [code, title]. Codes never change.
  const FIXED = {
    cash: ['1101', 'صندوق'],
    bank: ['110201', 'بانک'],
    eq: ['3101', 'سرمایه اولیه'],
    surplus: ['3102', 'مازاد (کسری) انباشته'],
    salary_exp: ['5101', 'هزینه حقوق و دستمزد'],
    ins_er: ['5102', 'هزینه بیمه سهم کارفرما'],
    holder_draw: ['3103', 'برداشت علی‌الحساب سهامداران']
  };
  const FIXED_CODES = new Set(Object.values(FIXED).map(v => v[0]));
  // 4199 / 5299 («سایر») and the standard heads below are reserved; bank accounts live under 1102 (110202…), other cash boxes under 1103.
  const RANGES = { i: [4101, 4198], e: [5201, 5298], ab: [110202, 110299], ac: [110301, 110399] };
  const STD_CODES = {
    'i:شهریه': '4101', 'i:ثبت‌نام': '4102', 'i:کتاب': '4103', 'i:سرویس': '4104', 'i:اردو': '4105', 'i:سایر': '4199', 'i:سایر درآمدها': '4199',
    'e:تعمیرات': '5202', 'e:تعمیر و نگهداری': '5202', 'e:لوازم و مصرفی': '5203', 'e:اداری و پشتیبانی': '5203', 'e:سایر': '5299', 'e:سایر هزینه‌ها': '5299'
  };
  const STD_SET = new Set(Object.values(STD_CODES));
  // Parent-only nodes of the four-level tree (group → kol → moein); postable accounts hang below them.
  const NODES = {
    '1': 'دارایی‌ها', '2': 'بدهی‌ها', '3': 'حقوق مالکانه', '4': 'درآمدها', '5': 'هزینه‌ها',
    '11': 'دارایی‌های جاری', '21': 'بدهی‌های جاری', '31': 'حقوق مالکانه (خالص دارایی‌ها)', '41': 'درآمدهای مدرسه', '51': 'هزینه‌های پرسنلی', '52': 'هزینه‌های عمومی',
    '1102': 'حساب‌های بانکی', '1103': 'صندوق‌های دیگر'
  };
  const levelOf = code => ({ 1: 1, 2: 2, 4: 3, 6: 4 })[String(code).length] || 0;
  const parentCode = code => { const c = String(code); return c.length === 6 ? c.slice(0, 4) : c.length === 4 ? c.slice(0, 2) : c.length === 2 ? c.slice(0, 1) : ''; };

  /** Stable code for an account key. `store` is a persistent {key: code} object (S.codes).
   *  `hint` is an optional legacy code kept for continuity so documents already posted do not change code. */
  function codeFor(store, key, hint, sub) {
    if (FIXED[key]) return FIXED[key][0];
    if (store[key]) return store[key];
    const kind = key.slice(0, 2) === 'i:' ? 'i' : key.slice(0, 2) === 'e:' ? 'e' : key.slice(0, 2) === 'a:' ? (sub === 'b' ? 'ab' : 'ac') : null;
    if (!kind) return '0000';
    const used = new Set(Object.values(store));
    FIXED_CODES.forEach(c => used.add(c));
    if (STD_CODES[key] && !used.has(STD_CODES[key])) { store[key] = STD_CODES[key]; return store[key]; }
    if (kind === 'i' || kind === 'e') STD_SET.forEach(c => used.add(c)); // reserved for the standard heads; they are picked up above
    const inRangeHint = h => { const n = Number(h); return n >= RANGES[kind][0] && n <= RANGES[kind][1]; };
    let code = hint && inRangeHint(hint) && !used.has(String(hint)) ? String(hint) : null; // a hint outside the kind's own range is ignored: heads never land in another group
    if (!code) {
      const [lo, hi] = RANGES[kind];
      for (let c = lo; c <= hi; c++) if (!used.has(String(c))) { code = String(c); break; }
    }
    if (!code) code = String(RANGES[kind][1] + 1 + Object.keys(store).length); // range exhausted: still unique
    store[key] = code;
    return code;
  }

  const classOf = code => Number(String(code)[0]) || 0;
  const groupOf = code => Number(String(code).slice(0, 2)) || 0;
  const natureOfCode = code => (CLASSES[classOf(code)] || { nature: 'dr' }).nature;

  /** Validation of one entry before it is made final. Returns an Arabic/Persian message or '' when valid. */
  function validate(lines, isKnownKey) {
    if (!Array.isArray(lines) || !lines.length) return 'سند بدون ردیف';
    let dr = 0, cr = 0, rows = 0;
    for (const z of lines) {
      if (!Array.isArray(z) || typeof z[0] !== 'string' || !z[0]) return 'ردیف بدون حساب';
      const d = Number(z[1]) || 0, c = Number(z[2]) || 0;
      if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) return 'مبلغ منفی یا نامعتبر';
      if (d && c) return 'یک ردیف نباید همزمان بدهکار و بستانکار باشد';
      if (!d && !c) continue;
      if (isKnownKey && !isKnownKey(z[0])) return 'حساب نامعتبر';
      dr += d; cr += c; rows++;
    }
    if (!rows) return 'سند بدون ردیف';
    if (dr !== cr) return 'بدهکار و بستانکار برابر نیست';
    return '';
  }

  const byDateNo = (a, b) => (String(a.d) < String(b.d) ? -1 : String(a.d) > String(b.d) ? 1 : (a.no || 0) - (b.no || 0));
  const sorted = entries => entries.slice().sort(byDateNo);
  const inRange = (d, from, to) => (!from || String(d) >= from) && (!to || String(d) <= to);

  /** Net (debit − credit) of one account for entries strictly before `from`. */
  function openingNet(entries, key, from) {
    if (!from) return 0;
    let n = 0;
    entries.forEach(e => { if (String(e.d) < from) e.l.forEach(z => { if (z[0] === key) n += (Number(z[1]) || 0) - (Number(z[2]) || 0); }); });
    return n;
  }

  /** General ledger of one account: opening, date-ordered rows with running balance, closing.
   *  Running balance is in the account's normal direction (debit-normal for assets/expenses, credit-normal otherwise). */
  function ledger(entries, key, code, range) {
    const from = range && range.from || '', to = range && range.to || '';
    const deb = natureOfCode(code) === 'dr', sign = deb ? 1 : -1;
    const opening = openingNet(entries, key, from) * sign;
    let run = opening, totDr = 0, totCr = 0;
    const rows = [];
    sorted(entries).forEach(e => {
      if (!inRange(e.d, from, to)) return;
      e.l.forEach(z => {
        if (z[0] !== key) return;
        const d = Number(z[1]) || 0, c = Number(z[2]) || 0;
        run += (d - c) * sign; totDr += d; totCr += c;
        rows.push({ e, dr: d, cr: c, bal: run, memo: z[4] || '', person: z[3] || '' });
      });
    });
    return { opening, rows, closing: run, totDr, totCr, nature: deb ? 'dr' : 'cr' };
  }

  /** Six-column trial balance: opening balance (everything before `from`), period turnover, closing balance. */
  function trial(entries, keys, infoOf, range) {
    const from = range && range.from || '', to = range && range.to || '';
    const acc = new Map();
    const get = k => acc.get(k) || (acc.set(k, { key: k, od: 0, oc: 0, td: 0, tc: 0 }), acc.get(k));
    keys.forEach(get);
    entries.forEach(e => {
      const before = from && String(e.d) < from, within = inRange(e.d, from, to);
      if (!before && !within) return; // after the report date
      e.l.forEach(z => {
        const a = get(z[0]), d = Number(z[1]) || 0, c = Number(z[2]) || 0;
        if (before) { a.od += d; a.oc += c; } else { a.td += d; a.tc += c; }
      });
    });
    const split = n => (n > 0 ? [n, 0] : [0, n < 0 ? -n : 0]);
    const rows = [...acc.values()].map(a => {
      const info = infoOf(a.key), on = a.od - a.oc, cn = on + a.td - a.tc;
      const [o1, o2] = split(on), [c1, c2] = split(cn);
      return { key: a.key, code: info.code, title: info.title, cls: classOf(info.code), grp: groupOf(info.code), openDr: o1, openCr: o2, turnDr: a.td, turnCr: a.tc, closeDr: c1, closeCr: c2 };
    }).filter(r => r.openDr || r.openCr || r.turnDr || r.turnCr || r.closeDr || r.closeCr)
      .sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
    const sum = f => rows.reduce((s, r) => s + r[f], 0);
    const totals = { openDr: sum('openDr'), openCr: sum('openCr'), turnDr: sum('turnDr'), turnCr: sum('turnCr'), closeDr: sum('closeDr'), closeCr: sum('closeCr') };
    const balanced = totals.openDr === totals.openCr && totals.turnDr === totals.turnCr && totals.closeDr === totals.closeCr;
    return { rows, totals, balanced };
  }

  /** Rows grouped by class and sub-group with subtotals, for display. */
  function grouped(tr) {
    const out = [];
    [1, 2, 3, 4, 5].forEach(c => {
      const rs = tr.rows.filter(r => r.cls === c);
      if (!rs.length) return;
      out.push({ type: 'class', cls: c, title: CLASSES[c].title });
      const gs = [...new Set(rs.map(r => r.grp))];
      gs.forEach(g => {
        out.push({ type: 'group', grp: g, title: GROUPS[g] || '' });
        rs.filter(r => r.grp === g).forEach(r => out.push({ type: 'account', row: r }));
      });
    });
    return out;
  }

  /** Lines of the reversing entry (debit ↔ credit); the optional person tag (4th item) is kept. */
  function reverseLines(lines) {
    return lines.map(z => { const r = [z[0], Number(z[2]) || 0, Number(z[1]) || 0]; if (z.length > 3) r.push(z[3]); return r; });
  }

  /** Movements of one student / employee (rows carry the person tag as 4th item): date-ordered rows and totals. */
  function personRows(entries, personId, infoOf, range) {
    const from = range && range.from || '', to = range && range.to || '';
    const rows = []; let dr = 0, cr = 0;
    sorted(entries).forEach(e => {
      if (!inRange(e.d, from, to)) return;
      e.l.forEach(z => {
        if (z[3] !== personId) return;
        const info = infoOf(z[0]), d = Number(z[1]) || 0, c = Number(z[2]) || 0;
        rows.push({ e, key: z[0], code: info.code, title: info.title, dr: d, cr: c });
        dr += d; cr += c;
      });
    });
    return { rows, totDr: dr, totCr: cr };
  }

  return { CLASSES, GROUPS, FIXED, NODES, STD_CODES, levelOf, parentCode, codeFor, classOf, groupOf, natureOfCode, validate, sorted, byDateNo, inRange, ledger, trial, grouped, openingNet, reverseLines, personRows };
});
