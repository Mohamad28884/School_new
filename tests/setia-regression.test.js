const test = require('node:test');
const assert = require('node:assert/strict');
const Setia = require('../setia-core.js');
const ctx = require('./fixtures/school-context-v210.js');
const ask = (q, context = ctx) => Setia.analyze(q, context, []);

const numberedRows = text => text.split('\n').filter(line => /^\d+\./.test(line));

test('relative current month uses ctx.today and excludes the prior month', () => {
  for (const q of ['هزینه‌های ماه جاری', 'هزینه‌ها این ماه', 'جمع هزینه همین ماه']) {
    const answer = ask(q);
    assert.match(answer, /۶,۵۰۰,۰۰۰ ریال/);
    assert.doesNotMatch(answer, /حقوق و دستمزد/);
  }
  assert.match(ask('هزینه‌های ماه گذشته'), /۳۹,۵۰۰,۰۰۰ ریال/);
});

test('relative month asks for an explicit month if no reference date is available', () => {
  const answer = ask('هزینه‌های ماه جاری', { ...ctx, today: undefined });
  assert.match(answer, /تاریخ امروز.*موجود نیست/);
  assert.doesNotMatch(answer, /کل دوره/);
});

test('top-N ordinal does not become a first-grade filter, but explicit grade still works', () => {
  const ranked = ask('۵ بدهکار اول');
  assert.equal(numberedRows(ranked).length, 5);
  assert.doesNotMatch(ranked, /کلاس: اول/);
  const grade = ask('بدهکاران کلاس اول');
  assert.match(grade, /کلاس: اول/);
  assert.match(grade, /تعداد: ۴ نفر/);
});

test('inclusive amount labels match the inclusive comparison used by the filter', () => {
  const minimum = ask('بدهکاران حداقل ۴۰ میلیون');
  assert.match(minimum, /مانده حداقل ۴۰,۰۰۰,۰۰۰ ریال/);
  assert.match(minimum, /تعداد: ۲ نفر/);
  const strict = ask('بدهکاران بالای ۴۰ میلیون');
  assert.match(strict, /مانده بیشتر از ۴۰,۰۰۰,۰۰۰ ریال/);
  assert.match(strict, /تعداد: ۱ نفر/);
  const maximum = ask('بدهکاران حداکثر ۲۵ میلیون');
  assert.match(maximum, /مانده حداکثر ۲۵,۰۰۰,۰۰۰ ریال/);
});

test('multi-month head report includes each explicitly requested month', () => {
  const answer = ask('گزارش سرفصل شهریه مهر و آبان');
  assert.match(answer, /مهر ۱۴۰۵/);
  assert.match(answer, /آبان ۱۴۰۵/);
  assert.match(answer, /۵۰,۰۰۰,۰۰۰ ریال/);
});

test('payroll aggregation preserves an explicit zero net payment', () => {
  const context = {
    today: '1405/09/21', summary: {}, students: [], staff: [], classes: [], payments: [],
    expenses: [{ date: '1405/08/28', category: 'حقوق', amount: 33000000, payroll: { netPaid: 0 } }],
    payroll: [], accounts: [], expensesByCategory: {}, expensesByMonth: {}, incomeByCategory: {}, incomeByMonth: {}
  };
  const answer = ask('جمع حقوق کارکنان', context);
  assert.match(answer, /جمع خالص پرداختی ثبت‌شده: ۰ ریال/);
  assert.doesNotMatch(answer, /جمع خالص پرداختی ثبت‌شده: ۳۳,۰۰۰,۰۰۰ ریال/);
});

test('cloud aggregate sanitization retains legitimate negative net amounts', () => {
  const safe = Setia.sanitizeCloudContext({
    incomeByCategory: { شهریه: -20, نامعتبر: 'not-a-number' },
    incomeByMonth: { '1405/08': -20 }
  });
  assert.equal(safe.incomeByCategory.شهریه, -20);
  assert.equal(safe.incomeByMonth['1405/08'], -20);
  assert.equal(safe.incomeByCategory.نامعتبر, 0);
});
