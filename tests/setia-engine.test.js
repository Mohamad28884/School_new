const test = require('node:test');
const assert = require('node:assert/strict');
const Setia = require('../setia-core.js');
const ctx = require('./fixtures/school-context.js');
const ask = (q, history) => Setia.analyze(q, ctx, history || []);

test('amount filters: "بالای ۱۰ میلیون" filters by remaining debt and states the unit', () => {
  const a = ask('بدهکاران بالای ۱۰ میلیون');
  assert.match(a, /مانده بیشتر از ۱۰,۰۰۰,۰۰۰ ریال/);
  assert.match(a, /تعداد: ۲۳ نفر/);
  const t = ask('بدهکاران بالای ۳۰ میلیون تومان');
  assert.match(t, /۳۰۰,۰۰۰,۰۰۰ ریال/);
  assert.match(t, /تومان به ریال تبدیل شد/);
  assert.match(ask('بدهکاران بالای 30,000,000'), /تعداد: ۱۶ نفر/);
});

test('top-N, highest and lowest debtors', () => {
  const top = ask('۵ بدهکار اول').split('\n').filter(l => /^\d\./.test(l));
  assert.equal(top.length, 5);
  assert.equal(ask('بدهکارترین دانش آموز کیست').split('\n').filter(l => /^\d\./.test(l)).length, 1);
  assert.match(ask('کمترین بدهی چقدر است'), /دارای بدهی/);
});

test('class and grade filters (full class, grade only, "کلاس اول")', () => {
  assert.match(ask('دانش آموزان کلاس پایه اول کلاس ۲'), /تعداد: ۱۰ نفر/);
  assert.match(ask('بدهکاران پایه دوم'), /کلاس: پایه دوم/);
  assert.match(ask('بدهکاران کلاس اول'), /کلاس: پایه اول/);
});

test('payment-status filters: settled, nothing paid, partial, overdue, nth installment', () => {
  assert.match(ask('چند نفر بدهی ندارند؟'), /تسویه‌شده[\s\S]*تعداد: ۷ نفر/);
  assert.match(ask('چه کسانی هنوز هیچ پرداختی نداشته اند؟'), /بدون هیچ پرداختی/);
  assert.match(ask('دانش آموزانی که نصف شهریه را داده اند'), /پرداخت جزئی/);
  assert.match(ask('چند نفر معوقه دارند'), /دارای مبلغ معوق[\s\S]*تعداد: ۱۶ نفر/);
  assert.match(ask('اولین قسط چه کسانی پرداخت نکرده اند'), /قسط ۱ پرداخت‌نشده/);
});

test('gender + debt and missing phone numbers', () => {
  assert.match(ask('دختران بدهکار'), /دختر — دارای بدهی/);
  const a = ask('دانش آموزان بدون شماره همراه');
  assert.match(a, /بدون شمارهٔ همراه ولی[\s\S]*تعداد: ۵ نفر/);
});

test('class comparison names the class with the highest debt and keeps the overdue note', () => {
  const a = ask('کدام کلاس بیشترین بدهی را دارد؟');
  assert.match(a, /بیشترین ماندهٔ بدهی: «پایه اول - کلاس ۲»/);
  assert.match(a, /معوق فقط بخش دارای سررسید گذشته است/);
  assert.match(ask('مقایسه کلاس ها از نظر وصول شهریه'), /بالاترین درصد وصول/);
});

test('accounts, staff aggregates, receivables, health and daily priorities', () => {
  assert.match(ask('موجودی صندوق چقدر است؟'), /صندوق مدرسه: ۱۲,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('موجودی بانک'), /بانک: ۲۵۰,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('جمع حقوق پایه کارکنان'), /جمع حقوق پایه: ۲۸۰,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('میانگین حقوق معلمان'), /میانگین حقوق پایه: ۹۰,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('کل مطالبات وصول نشده'), /مطالبات وصول‌نشده[\s\S]*کل مانده: ۸۳۰,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('آیا مدرسه در وضعیت خوبی است؟'), /ارزیابی وضعیت مالی/);
  assert.match(ask('امروز چه کارهایی باید انجام بدهم؟'), /اولویت‌های پیشنهادی امروز/);
});

test('full staff name beats a partial student-name match', () => {
  const a = ask('حقوق مریم حسینی چقدر است');
  assert.match(a, /مریم حسینی/);
  assert.doesNotMatch(a, /پروندهٔ مالی/);
});

test('single-student questions get a short direct answer first', () => {
  assert.match(ask('پدر علی رضایی کیست'), /نام پدر علی رضایی: پدر رضایی/);
  assert.match(ask('شماره دانش آموزی علی رضایی'), /شمارهٔ دانش‌آموزی علی رضایی: 100/);
  assert.match(ask('قسط بعدی علی رضایی چه زمانی است'), /قسط بعدی علی رضایی/);
  assert.match(ask('علی رضایی چقدر بدهکار است'), /مانده بدهی علی رضایی/);
});

test('short generic words are never mistaken for a student name', () => {
  ['آخرین پرداخت ها', 'سود و زیان مدرسه'].forEach(q => assert.doesNotMatch(ask(q), /پروندهٔ مالی/));
  assert.doesNotMatch(ask('امروز چه کارهایی باید انجام بدهم؟'), /من دستیار هوشمند/);
});

test('unknown questions get helpful example questions instead of a dead end', () => {
  assert.match(ask('فلان بهمان چیست'), /نمونه پرسش‌هایی که پاسخ می‌دهم/);
});
