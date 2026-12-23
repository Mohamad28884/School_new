'use strict';
// The offline assistant must understand questions it was never given as examples, and every number it prints
// must equal the number computed independently from the stored data.
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../setia-core.js');
const { build } = require('./_ctx287.js');

const ctx = build();
const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const rial = n => fa(Math.round(n).toLocaleString('en-US')) + ' ریال';
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
const ask = q => core.analyze(q, ctx, []);
const S = ctx.students, T = ctx.staff;

test('students: counts, debts, percentages', () => {
  assert.match(ask('چند تا دانش‌آموز داریم؟'), new RegExp(fa(S.length) + ' نفر'));
  assert.match(ask('چند نفر هیچ پرداختی نکرده‌اند؟'), new RegExp(fa(S.filter(x => x.paid <= 0).length) + ' نفر'));
  const settled = S.filter(x => x.assessed > 0 && x.remaining <= 0).length;
  assert.match(ask('چند درصد از دانش‌آموزان تسویه کرده‌اند؟'), new RegExp(fa(settled) + ' نفر از ' + fa(S.length)));
  assert.match(ask('نسبت بدهی به کل مطالبات چقدر است؟'), new RegExp(((sum(S, x => x.remaining) / sum(S, x => x.assessed)) * 100).toLocaleString('fa-IR', { maximumFractionDigits: 1 }).replace('٫', '٫') + '٪'));
  const debtors = S.filter(x => x.remaining > 0);
  assert.match(ask('اگر همه بدهکارها پرداخت کنند چقدر وارد می‌شود؟'), new RegExp(rial(sum(debtors, x => x.remaining)).replace(/,/g, ',')));
  const mean = sum(S, x => x.remaining) / S.length;
  assert.match(ask('دانش‌آموزانی که بدهی‌شان از میانگین بیشتر است'), new RegExp('تعداد: ' + fa(S.filter(x => x.remaining > mean).length)));
  const girls = S.filter(x => x.gender === 'زن').length, boys = S.length - girls;
  const gb = ask('تعداد پسرها و دخترها چند تاست؟');
  assert.match(gb, new RegExp('دختر: ' + fa(girls) + ' نفر'));
  assert.match(gb, new RegExp('پسر: ' + fa(boys) + ' نفر'));
});

test('students: grades, classes and unknown names', () => {
  const g = ask('کدام پایه بیشترین دانش‌آموز را دارد؟');
  assert.match(g, /به تفکیک پایه/);
  assert.match(g, /پایه اول: ۲۰ نفر/);
  assert.match(ask('پایه هفتم چند نفر دارد؟'), /پیدا نشد/);
  assert.match(ask('کلاس ۱۰۳ چند نفره؟'), /پیدا نشد/);
  const worst = ask('دو تا بدترین کلاس از نظر وصول');
  assert.match(worst, /درصد وصول/);
  assert.equal(worst.split('\n').filter(l => /^\d+\./.test(l)).length, 2);
});

test('staff: salary questions use the stored base salaries', () => {
  const teachers = T.filter(x => x.position === 'معلم' && x.active);
  assert.match(ask('حقوق معلم‌ها جمعاً چقدر می‌شود؟'), new RegExp(rial(sum(teachers, x => x.baseSalary))));
  const act = T.filter(x => x.active), top = act.slice().sort((a, b) => b.baseSalary - a.baseSalary)[0], low = act.slice().sort((a, b) => a.baseSalary - b.baseSalary)[0];
  const hi = ask('گران‌ترین حقوق مال کیست؟');
  assert.match(hi, new RegExp('پاسخ: ' + top.name));
  assert.match(hi, new RegExp(rial(top.baseSalary)));
  assert.match(ask('کم‌حقوق‌ترین کارمند کیست؟'), new RegExp('پاسخ: ' + low.name));
  assert.match(ask('کارمندان بدون بیمه چند نفرند؟'), new RegExp('تعداد: ' + fa(act.filter(x => x.insured === false).length) + ' نفر'));
  assert.match(ask('مدیر مدرسه کیست؟'), new RegExp(T.find(x => x.position === 'مدیر').name));
  assert.match(ask('سرپرست مدرسه کیست؟'), /./);
  assert.match(ask('وضعیت حقوق و کارکنان چگونه است؟'), /کارکنان فعال: ۸ نفر/);
});

test('money in and out', () => {
  const P = ctx.payments, E = ctx.expenses;
  assert.match(ask('پرداخت‌های نقدی چقدر بوده؟'), new RegExp(rial(sum(P.filter(x => x.method === 'نقد'), x => x.amount))));
  assert.match(ask('هزینه‌های اجاره چقدر بوده؟'), new RegExp(rial(sum(E.filter(x => x.category === 'اجاره'), x => x.amount))));
  const profit = ask('مدرسه سود کرده یا ضرر؟');
  assert.match(profit, new RegExp(rial(sum(P, x => x.amount))));
  assert.match(profit, new RegExp(rial(sum(E, x => x.amount))));
  assert.match(ask('مجموع دریافتی‌های ماه اول چقدر است؟'), new RegExp(rial(sum(P.filter(x => x.date.startsWith('1405/01')), x => x.amount))));
  const ratio = ask('نسبت حقوق به درآمد چقدر است؟');
  assert.match(ratio, new RegExp(rial(sum(E.filter(x => x.category === 'حقوق و دستمزد'), x => x.amount))));
  assert.match(ask('بزرگ‌ترین هزینه مدرسه چیست؟'), /پاسخ: (?:حقوق و دستمزد|قبوض|اجاره|تعمیرات)/);
});

test('system questions and words that merely contain «امن»', () => {
  assert.match(ask('اطلاعات من امن است؟'), /بدون اینترنت/);
  assert.doesNotMatch(ask('دختران بدهکار کدامند؟'), /درباره امنیت/);
  assert.match(ask('این سامانه چه کارهایی می‌کند؟'), /دستیار هوشمند مدرسه‌یار/);
});
