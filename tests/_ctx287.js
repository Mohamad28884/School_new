'use strict';
// Synthetic school used to check the offline question planner against independently computed numbers.
const names = ['علی', 'زهرا', 'محمد', 'فاطمه', 'حسین', 'مریم', 'رضا', 'سارا', 'مهدی', 'نرگس'];
const fams = ['رضایی', 'کبری', 'صادقی', 'زندی', 'جباری', 'احمدی', 'موسوی', 'کریمی', 'حسینی', 'نوری'];
const grades = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم'];
function build() {
  const students = [];
  for (let i = 0; i < 120; i++) {
    const g = grades[i % 6], cls = `پایه ${g} - کلاس ${g === 'اول' ? '' : ''}${(i % 6) + 1}0${(i % 2) + 1}`.replace('  ', ' ');
    const assessed = 100e6 + (i % 7) * 10e6, paid = (i % 5) * 25e6 > assessed ? assessed : (i % 5) * 25e6;
    students.push({ student: names[i % 10] + ' ' + fams[(i * 7) % 10] + ' ' + String.fromCharCode(1575 + (i % 20)) + String.fromCharCode(1575 + ((i * 3) % 20)), class: cls, gender: i % 2 ? 'زن' : 'مرد', assessed, paid, remaining: assessed - paid, overdue: i % 3 === 0 ? 5e6 : 0, dues: [], hasPhone: i % 4 !== 0 });
  }
  const staff = [];
  const pos = ['معلم', 'معلم', 'معلم', 'معلم', 'معلم', 'معلم', 'خدمتگزار', 'خدمتگزار', 'مدیر', 'معاون'];
  for (let i = 0; i < 10; i++) staff.push({ name: names[(i + 2) % 10] + ' ' + fams[(i + 3) % 10] + ' ' + String.fromCharCode(1585 + i), position: pos[i], active: i !== 9 && i !== 6, gender: i % 3 === 0 ? 'مرد' : 'زن', baseSalary: (80 + i * 5) * 1e6, allowances: 5e6, insured: i % 4 !== 0, workingSince: `${1395 + i}/05/01` });
  const payments = [], expenses = [];
  const cats = ['شهریه', 'ثبت‌نام', 'سرویس'], methods = ['نقد', 'کارت', 'چک'];
  for (let i = 0; i < 60; i++) payments.push({ date: `1405/${String(1 + (i % 4)).padStart(2, '0')}/${String(1 + (i % 28)).padStart(2, '0')}`, amount: (10 + (i % 9)) * 1e6, category: cats[i % 3], method: methods[i % 3], student: students[i].student, class: students[i].class, refund: false });
  const ecats = ['اجاره', 'قبوض', 'حقوق و دستمزد', 'تعمیرات'];
  for (let i = 0; i < 40; i++) expenses.push({ date: `1405/${String(1 + (i % 4)).padStart(2, '0')}/${String(1 + (i % 28)).padStart(2, '0')}`, category: ecats[i % 4], amount: (3 + (i % 7)) * 1e6, note: '' });
  const payroll = [];
  for (let i = 0; i < 8; i++) payroll.push({ employee: staff[i].name, year: 1405, month: 3, gross: staff[i].baseSalary + 5e6, net: staff[i].baseSalary, status: i < 5 ? 'paid' : 'pending' });
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  return { school: 'نمونه', schoolYear: '1405-1406', today: '1405/04/10', summary: { studentCount: students.length, classCount: 12, gradeCount: 6, staffCount: staff.length, activeStaffCount: staff.filter(x => x.active).length, totalAssessed: sum(students, x => x.assessed), totalCollected: sum(students, x => x.paid), totalOutstanding: sum(students, x => x.remaining), totalOverdue: sum(students, x => x.overdue), totalExpenses: sum(expenses, x => x.amount) }, students, staff, payments, expenses, payroll, classes: [], pending: [], expensesByCategory: {}, expensesByMonth: {} };
}
module.exports = { build };
