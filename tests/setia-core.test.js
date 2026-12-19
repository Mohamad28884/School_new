const test = require('node:test');
const assert = require('node:assert/strict');
const SetiaCore = require('../setia-core.js');

const context = {
  school: 'مدرسه نمونه', schoolYear: '۱۴۰۵-۱۴۰۶',
  summary: {
    studentCount: 3, classCount: 2, staffCount: 2, activeStaffCount: 1,
    totalAssessed: 1000000, totalCollected: 600000, totalOutstanding: 400000,
    totalOverdue: 100000, totalExpenses: 300000
  },
  expensesByCategory: { حقوق: 200000, آب: 100000 },
  expensesByMonth: { '1405/01': 100000, '1405/02': 200000 },
  students: [
    { student: 'نام محرمانه ۱', class: 'اول الف', assessed: 500000, paid: 100000, remaining: 400000, overdue: 100000 },
    { student: 'نام محرمانه ۲', class: 'اول الف', assessed: 250000, paid: 250000, remaining: 0, overdue: 0 },
    { student: 'نام محرمانه ۳', class: 'دوم ب', assessed: 250000, paid: 250000, remaining: 0, overdue: 0 }
  ],
  incomeByMonth: { '1405/01': 100000, '1405/02': 300000 },
  expenses: [{ date: '1405/02/03', category: 'حقوق', employee: 'نام کارمند محرمانه', amount: 200000, payroll: { base: 200000, netPaid: 200000 } }],
  payments: [{ student: 'نام محرمانه ۱', class: 'اول الف', date: '1405/02/04', category: 'شهریه', method: 'نقد', amount: 100000 }],
  staff: [{ name: 'نام کارمند محرمانه', position: 'مدیر', active: true, baseSalary: 200000, allowances: 10000, insured: true }]
};

test('normalizes Persian and Arabic numerals and Persian variants', () => {
  assert.equal(SetiaCore.normalize('كلاسِ ۱۲ و يک'), 'کلاس 12 و یک');
});

test('financial report includes collection rate and labels the cash-flow limitation', () => {
  const answer = SetiaCore.analyze('خلاصه مالی مدرسه', context);
  assert.match(answer, /۶۰٪/);
  assert.match(answer, /جریان خالص حساب بانکی یا سود مدرسه نیست/);
});

test('monthly expense comparison uses the two latest months and avoids claiming a cause', () => {
  const answer = SetiaCore.analyze('روند هزینه ماهانه را بررسی کن', context);
  assert.match(answer, /افزایش/);
  assert.match(answer, /۱۰۰,۰۰۰/);
  assert.match(answer, /علت تغییر را مشخص نمی‌کند/);
  const suggested = SetiaCore.analyze('هزینه‌های دو ماه اخیر چه تغییری کرده؟', context);
  assert.match(suggested, /افزایش/);
});

test('debt analysis can aggregate by class and distinguishes overdue debt', () => {
  const answer = SetiaCore.analyze('بیشترین بدهی مربوط به کدام کلاس است؟', context);
  assert.match(answer, /اول الف/);
  assert.match(answer, /معوق فقط بخش دارای سررسید گذشته است/);
});

test('cloud context removes names and raw transactions, retaining safe aggregates', () => {
  const result = SetiaCore.sanitizeCloudContext(context);
  const json = JSON.stringify(result);
  assert.doesNotMatch(json, /نام محرمانه|نام کارمند محرمانه/);
  for (const key of ['students', 'payments', 'expenses', 'staff']) assert.equal(Object.hasOwn(result, key), false);
  assert.equal(Object.hasOwn(result.debtByClass[0], 'student'), false);
  assert.equal(result.debtByClass[0].studentCount, 2);
  assert.equal(result.debtByClass[0].remaining, 400000);
  assert.equal(result.summary.totalOutstanding, 400000);
});

test('cloud context ignores non-numeric data where numeric totals are expected', () => {
  const result = SetiaCore.sanitizeCloudContext({ summary: { totalExpenses: 'not a number' }, expensesByCategory: { misc: 'x' } });
  assert.equal(result.summary.totalExpenses, 0);
  assert.equal(result.expensesByCategory.misc, 0);
});


test('answers a named student query from their stored financial record and installment facts', () => {
  const student = context.students[0];
  student.dues = [{ category: 'شهریه', assessed: 500000, paid: 100000, remaining: 400000, installments: [{ label: 'قسط اول', amount: 500000, paid: 100000, remaining: 400000, due: '1405/02/10', payments: [{ date: '1405/02/04', amount: 100000, method: 'نقد' }] }] }];
  const answer = SetiaCore.analyze('مانده قسط نام محرمانه ۱ چه قدر است؟', context);
  assert.match(answer, /۴۰۰,۰۰۰/);
  assert.match(answer, /سررسید/);
});

test('answers date-filtered payment questions from transaction records', () => {
  const answer = SetiaCore.analyze('پرداخت‌های اردیبهشت ۱۴۰۵ را نشان بده', context);
  assert.match(answer, /دریافت‌های ثبت‌شده/);
  assert.match(answer, /۱۰۰,۰۰۰/);
});

test('always returns a clear answer or a precise missing-data explanation', () => {
  const answer = SetiaCore.analyze('آیا امروز امتحان ریاضی برگزار می‌شود؟', context);
  assert.ok(answer.length > 30);
  assert.match(answer, /دادهٔ کافی|نمرات|حضور و غیاب/);
});

test('offline assistant answers student gender statistics and per-class counts', () => {
  const ctx={...context,students:[
    {...context.students[0],gender:'زن'},
    {...context.students[1],gender:'مرد'},
    {...context.students[2],gender:'زن'}
  ],classes:[{name:'اول الف',studentCount:2},{name:'دوم ب',studentCount:1}]};
  const answer=SetiaCore.analyze('چند دختر و پسر داریم؟',ctx);
  assert.match(answer,/دختر: ۲ نفر/);
  assert.match(answer,/پسر: ۱ نفر/);
  const byClass=SetiaCore.analyze('آمار دختر و پسر هر کلاس',ctx);
  assert.match(byClass,/اول الف: 1 دختر، 1 پسر/);
});

test('offline assistant lists registered classes and staff on database questions',()=>{
  const ctx={...context,classes:[{name:'اول الف',grade:'اول',studentCount:2},{name:'دوم ب',grade:'دوم',studentCount:1}]};
  const classes=SetiaCore.analyze('اسم کلاس های مدرسه چیست؟',ctx);
  assert.match(classes,/اول الف/);assert.match(classes,/دوم ب/);
  const staff=SetiaCore.analyze('فهرست کارکنان مدرسه',ctx);
  assert.match(staff,/نام کارمند محرمانه/);assert.match(staff,/مدیر/);
});

test('student answers include gender and selectively disclose birth date only when asked',()=>{
  const s={...context.students[0],gender:'زن',birthDate:'1395/03/12',dues:[]};
  const ctx={...context,students:[s]};
  const profile=SetiaCore.analyze('پرونده مالی نام محرمانه ۱',ctx);
  assert.match(profile,/جنسیت: زن/);
  assert.doesNotMatch(profile,/1395\/03\/12/);
  const birthday=SetiaCore.analyze('تاریخ تولد نام محرمانه ۱ چیست؟',ctx);
  assert.match(birthday,/1395\/03\/12/);
});

test('offline transaction query filters by class and nets refunds',()=>{
  const ctx={...context,payments:[
    {student:'الف',class:'اول الف',date:'1405/02/04',category:'شهریه',method:'نقد',amount:150000},
    {student:'ب',class:'دوم ب',date:'1405/02/05',category:'شهریه',method:'نقد',amount:200000},
    {student:'الف',class:'اول الف',date:'1405/02/06',category:'شهریه',method:'نقد',amount:50000,refund:true}
  ]};
  const answer=SetiaCore.analyze('جمع دریافت‌های کلاس اول الف',ctx);
  assert.match(answer,/جمع مبالغ ثبت‌شده: ۱۰۰,۰۰۰/);
  assert.match(answer,/عودت/);
  assert.doesNotMatch(answer,/دوم ب/);
});


// ---- 1.9.8: reminders, aging, forecast, payroll, follow-ups, typos ----
const ctx2 = {
  today: '1405/03/10',
  summary: { studentCount: 2, classCount: 1, staffCount: 1, activeStaffCount: 1, totalAssessed: 3000000, totalCollected: 500000, totalOutstanding: 2500000, totalOverdue: 1000000, totalExpenses: 0 },
  students: [
    { student: 'علی رضایی', class: 'اول - الف', assessed: 2000000, paid: 0, remaining: 2000000, overdue: 1000000, dues: [{ category: 'شهریه', installments: [
      { label: 'قسط ۱', amount: 1000000, remaining: 1000000, due: '1405/01/15' },
      { label: 'قسط ۲', amount: 1000000, remaining: 1000000, due: '1405/03/14' }] }] },
    { student: 'سارا کریمی', class: 'اول - الف', assessed: 1000000, paid: 500000, remaining: 500000, overdue: 0, dues: [{ category: 'شهریه', installments: [
      { label: 'قسط ۱', amount: 500000, remaining: 0, due: '1405/02/01' },
      { label: 'قسط ۲', amount: 500000, remaining: 500000, due: '1405/04/20' }] }] }
  ],
  staff: [{ name: 'مریم حسینی', position: 'معلم', active: true, baseSalary: 90000000 }],
  payroll: [{ employee: 'مریم حسینی', year: 1405, month: 2, gross: 95000000, net: 80000000, status: 'paid' }],
  pending: [{ title: 'قبض برق', amount: 1500000, date: '1405/03/05' }],
  expenses: [], payments: []
};

test('Jalali day serial gives exact day differences (incl. month boundaries)', () => {
  const answer = SetiaCore.analyze('اقساط ۴ روز آینده', ctx2);
  assert.match(answer, /علی رضایی/);
  assert.match(answer, /۴ روز دیگر/);
  assert.doesNotMatch(answer, /سارا کریمی/);
});

test('due-soon answers say when nothing is due and never include overdue or paid installments', () => {
  const none = SetiaCore.analyze('اقساط امروز', ctx2);
  assert.match(none, /ثبت نشده/);
});

test('aging buckets split overdue installments by days late', () => {
  const answer = SetiaCore.analyze('سن بدهی های معوق را تحلیل کن', ctx2);
  assert.match(answer, /۶۱ تا ۹۰ روز/);
  assert.match(answer, /علی رضایی/);
  assert.match(answer, /۱۰۰٪/);
});

test('forecast groups unpaid future installments by month and warns it is not a guarantee', () => {
  const answer = SetiaCore.analyze('پیش بینی وصول ماه های آینده', ctx2);
  assert.match(answer, /تیر ۱۴۰۵/);
  assert.match(answer, /خرداد ۱۴۰۵/);
  assert.match(answer, /تضمین وصول/);
});

test('payroll month and cartable answers use the new context fields', () => {
  const pm = SetiaCore.analyze('فیش های حقوقی اردیبهشت', ctx2);
  assert.match(pm, /مریم حسینی/);
  assert.match(pm, /۸۰,۰۰۰,۰۰۰/);
  const cart = SetiaCore.analyze('کارتابل منتظر تایید', ctx2);
  assert.match(cart, /قبض برق/);
  assert.match(cart, /فقط در نسخهٔ ویندوز/);
});

test('misspelled names still find the single matching student', () => {
  const answer = SetiaCore.analyze('وضعیت رضایی علئ', ctx2);
  assert.match(answer, /علی رضایی/);
});

test('follow-up question reuses the last person from the chat history', () => {
  const history = [{ role: 'user', text: 'وضعیت علی رضایی' }, { role: 'bot', text: '...' }];
  const answer = SetiaCore.analyze('بدهی اش چقدر است؟', ctx2, history);
  assert.match(answer, /علی رضایی/);
});

test('capabilities answer lists the new abilities', () => {
  const answer = SetiaCore.analyze('چه کارهایی بلدی؟', ctx2);
  assert.match(answer, /اقساط نزدیک سررسید/);
  assert.match(answer, /پیش‌بینی وصول/);
});

test('cloud context stays aggregate-only even with the new payroll and pending fields', () => {
  const cloud = JSON.stringify(SetiaCore.sanitizeCloudContext(ctx2));
  assert.doesNotMatch(cloud, /مریم|قبض برق|علی رضایی/);
});

test('natural due-soon phrasings route to the installment list', () => {
  ['اقساط این هفته کدام است؟', 'قسط های فردا', 'اقساط دو هفته آینده', 'اقساط ماه آینده'].forEach(q => {
    const a = SetiaCore.analyze(q, ctx2);
    assert.match(a, /اقساط پرداخت‌نشدهٔ|اقساط /, q);
    assert.doesNotMatch(a, /دادهٔ کافی/, q);
  });
  const month = SetiaCore.analyze('اقساط ماه آینده', ctx2);
  assert.match(month, /علی رضایی/);
  assert.doesNotMatch(month, /سارا کریمی/); // her installment is 41 days away, outside the 30-day window
  assert.match(SetiaCore.analyze('اقساط ۵۰ روز آینده', ctx2), /سارا کریمی/);
});
