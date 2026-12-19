// Synthetic context in the exact shape produced by setiaContext() in 2.1.0 (payroll slips, deleted records, accounts, staff details).
const students = [];
const classes = [
  { name: 'اول - الف', grade: 'اول', stage: 'ابتدایی', studentCount: 3 },
  { name: 'اول - ب', grade: 'اول', stage: 'ابتدایی', studentCount: 2 },
  { name: 'دوم - الف', grade: 'دوم', stage: 'ابتدایی', studentCount: 2 }
];
const spec = [
  ['علی رضایی', 'اول - الف', 40000000, 10000000], ['سارا کریمی', 'اول - الف', 40000000, 40000000], ['مریم احمدی', 'اول - الف', 40000000, 0],
  ['رضا موسوی', 'اول - ب', 40000000, 20000000], ['نرگس نوری', 'اول - ب', 40000000, 40000000],
  ['پارسا جعفری', 'دوم - الف', 50000000, 25000000], ['هانیه صادقی', 'دوم - الف', 50000000, 0]
];
spec.forEach(([n, c, a, p]) => {
  const inst = [0, 1].map(k => ({ label: 'قسط ' + (k + 1), amount: a / 2, paid: Math.min(a / 2, Math.max(0, p - k * a / 2)), remaining: Math.max(0, a / 2 - Math.max(0, p - k * a / 2)), due: k ? '1405/10/10' : '1405/08/10', payments: [] }));
  students.push({ student: n, class: c, gender: 'مرد', father: 'پدر', studentNo: '1', assessed: a, paid: p, remaining: a - p, overdue: 0, dues: [{ category: 'شهریه', type: 'شهریه', assessed: a, paid: p, remaining: a - p, installments: inst }] });
});
students.push({ student: 'کیان صالحی', class: 'اول - الف', gender: 'مرد', assessed: 5000000, paid: 0, remaining: 5000000, overdue: 0, dues: [{ category: 'سرویس', type: 'مطالبه', assessed: 5000000, paid: 0, remaining: 5000000, installments: [] }] });
const slip = (employee, month, base, extra) => Object.assign({ employee, year: 1405, month, date: '1405/' + String(month).padStart(2, '0') + '/28', workingDays: 30, monthDays: 30, base, responsibility: 5000000, overtime: 2000000, gross: base + 7000000, totalDeductions: 8000000, net: base + 7000000 - 8000000, insuredBase: base + 7000000, employeeInsurance: 6000000, employerInsurance: 18000000, unemploymentInsurance: 3000000, tax: 2000000, account: 'بانک ملی', allowances: [{ title: 'حق مسکن', amount: 0 }], deductions: [{ title: 'بیمه سهم کارمند', amount: 6000000 }, { title: 'مالیات', amount: 2000000 }], status: 'paid' }, extra || {});
const ctx = {
  school: 'دبستان نمونه', schoolYear: '1405-1406', today: '1405/09/21', edition: 'windows', access: 'admin',
  summary: { studentCount: 8, classCount: 3, gradeCount: 2, staffCount: 2, activeStaffCount: 2, totalAssessed: 0, totalCollected: 0, totalOutstanding: 0, totalOverdue: 0, totalExpenses: 0 },
  students,
  payments: [
    { date: '1405/08/05', amount: 10000000, method: 'نقد', category: 'شهریه', student: 'علی رضایی', class: 'اول - الف', refund: false },
    { date: '1405/08/20', amount: 40000000, method: 'کارت', category: 'شهریه', student: 'سارا کریمی', class: 'اول - الف', refund: false },
    { date: '1405/09/03', amount: 20000000, method: 'نقد', category: 'شهریه', student: 'رضا موسوی', class: 'اول - ب', refund: false }
  ],
  expenses: [
    { date: '1405/08/02', category: 'برق', amount: 5000000 },
    { date: '1405/08/15', category: 'آب', amount: 1500000 },
    { date: '1405/08/28', category: 'حقوق و دستمزد', amount: 33000000, employee: 'مریم حسینی', payroll: { netPaid: 20000000 } },
    { date: '1405/09/10', category: 'برق', amount: 4000000 },
    { date: '1405/09/18', category: 'نظافت', amount: 2500000 }
  ],
  expensesByCategory: { برق: 9000000, آب: 1500000, 'حقوق و دستمزد': 33000000, نظافت: 2500000 },
  incomeByCategory: { شهریه: 70000000 }, expensesByMonth: {}, incomeByMonth: {},
  staff: [
    { name: 'مریم حسینی', position: 'معلم', active: true, gender: 'زن', father: 'حسن', birthDate: '1370/05/12', marital: 'متأهل', kids: 1, baseSalary: 90000000, responsibility: 5000000, allowances: 0, insured: true, workingSince: '1398/07/01', nationalId: '0012345678', phone: '09121112233', address: 'تهران', insuranceNo: '123456', sheba: 'IR000000000000000000000000' },
    { name: 'احمد کریمی', position: 'مدیر', active: true, gender: 'مرد', baseSalary: 120000000, responsibility: 0, allowances: 0, insured: true, workingSince: '1395/07/01' }
  ],
  classes,
  accounts: [
    { name: 'صندوق مدرسه', type: 'cash', bank: '', active: true, opening: 1000000, openingDate: '1405/07/01', balance: 12000000 },
    { name: 'بانک ملی', type: 'bank', bank: 'ملی', active: true, opening: 100000000, openingDate: '1405/07/01', balance: 250000000 },
    { name: 'بانک سامان', type: 'bank', bank: 'سامان', active: true, opening: 0, openingDate: '', balance: 30000000 }
  ],
  payroll: [slip('مریم حسینی', 8, 90000000), slip('مریم حسینی', 9, 90000000), slip('احمد کریمی', 9, 120000000)],
  pending: [], deletedStudents: [{ student: 'امیر تهرانی', class: 'اول - ب', deletedAt: '1405/08/30', assessed: 40000000, paid: 10000000 }],
  deletedTransactions: [{ date: '1405/09/01', student: 'علی رضایی', class: 'اول - الف', category: 'سرویس', amount: 3000000, paid: 0 }]
};
module.exports = ctx;
