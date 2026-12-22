'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../setia-core.js');

function ctx() {
  const students = [];
  for (let i = 0; i < 30; i++) students.push({ student: 'دانش‌آموز ' + i, class: 'کلاس ' + (1 + i % 3), assessed: 100e6, paid: i * 2e6, remaining: 100e6 - i * 2e6, overdue: 0, dues: [], hasPhone: true });
  const staff = [
    { name: 'الف', position: 'معلم', active: true, baseSalary: 80e6 },
    { name: 'ب', position: 'معلم', active: true, baseSalary: 90e6 },
    { name: 'ج', position: 'مدیر', active: false, baseSalary: 100e6 }
  ];
  const payroll = [{ employee: 'الف', year: 1405, month: 8, gross: 90e6, net: 80e6, status: 'paid' }, { employee: 'ب', year: 1405, month: 8, gross: 95e6, net: 85e6, status: 'pending' }];
  return { school: 'نمونه', schoolYear: '1405-1406', summary: { studentCount: 30, classCount: 3, staffCount: 3, activeStaffCount: 2, totalAssessed: 3e9, totalCollected: 0, totalOutstanding: 2e9, totalOverdue: 0, totalExpenses: 0 }, students, staff, payroll, classes: [], expenses: [], payments: [], pending: [] };
}

test('«وضعیت حقوق و کارکنان چگونه است؟» is a data question, not a how-to question', () => {
  const a = core.analyze('وضعیت حقوق و کارکنان چگونه است؟', ctx(), []);
  assert.match(a, /وضعیت حقوق و کارکنان/);
  assert.match(a, /کارکنان فعال: ۲ نفر/);
  assert.match(a, /غیرفعال: ۱ نفر/);
  assert.match(a, /منتظر پرداخت: ۱/);
  assert.doesNotMatch(a, /راهنمای دقیقی/);
});

test('default chip questions give relevant data answers', () => {
  const a = core.analyze('وضعیت حقوق و کارکنان مدرسه را گزارش بده', ctx(), []);
  assert.match(a, /تفکیک سمت/);
  const d = core.analyze('۱۰ بدهکار اول مدرسه را با مبلغ بدهی نشان بده', ctx(), []);
  assert.equal(d.split('\n').filter(l => /^\d+\./.test(l)).length, 10);
  assert.match(d, /بیشترین بدهی/);
});

test('plural «کدام دانش‌آموزان بیشترین بدهی» lists ten students; singular lists one', () => {
  const plural = core.analyze('کدام دانش‌آموزان بیشترین بدهی را دارند؟', ctx(), []);
  assert.equal(plural.split('\n').filter(l => /^\d+\./.test(l)).length, 10);
  const one = core.analyze('کدام دانش‌آموز بیشترین بدهی را دارد؟', ctx(), []);
  assert.equal(one.split('\n').filter(l => /^\d+\./.test(l)).length, 1);
});

test('a real how-to question still reaches the guide', () => {
  const a = core.analyze('چطور فیش حقوقی صادر کنم؟', ctx(), []);
  assert.match(a, /فیش ماهانه/);
});
