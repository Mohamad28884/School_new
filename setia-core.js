(function (root) {
  'use strict';

  const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const SUMMARY_FIELDS = [
    'studentCount', 'classCount', 'gradeCount', 'staffCount', 'activeStaffCount',
    'totalAssessed', 'totalCollected', 'totalOutstanding', 'totalOverdue', 'totalExpenses'
  ];

  function toAscii(value) {
    return String(value == null ? '' : value)
      .replace(/[۰-۹]/g, d => String(DIGITS.indexOf(d)))
      .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }

  function normalize(value) {
    return toAscii(value).toLowerCase()
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[\u200c\u200f]/g, ' ')
      .replace(/[؟?!،؛,:.()[\]{}«»"'`]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function number(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function faCount(value) { return number(value).toLocaleString('fa-IR'); }

  function money(value) {
    const n = Math.round(number(value));
    return n.toLocaleString('en-US').replace(/\d/g, d => DIGITS[Number(d)]) + ' ریال';
  }

  function percent(value, total) {
    return total > 0 ? (value * 100 / total).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + '٪' : 'قابل محاسبه نیست (مخرج صفر است)';
  }

  // پاسخ عادی اطلاعات کافی دارد؛ با درخواست صریح کاربر، فهرست گسترده‌تر می‌شود.
  function detailLimit(question, total, normal = 30) {
    const q = normalize(question || '');
    const full = /همه|کامل|فهرست کامل|جزئیات بیشتر|اطلاعات بیشتر|بیشتر|تمام|یکجا/.test(q);
    return Math.min(Math.max(0, total), full ? 200 : normal);
  }

  function sortedMonths(map) {
    return Object.entries(map || {}).map(([key, amount]) => ({ key, amount: number(amount) }))
      .filter(x => /^\d{4}[/-]\d{1,2}$/.test(toAscii(x.key)))
      .sort((a, b) => toAscii(a.key).replace('-', '/').localeCompare(toAscii(b.key).replace('-', '/')));
  }

  function monthName(key) {
    const names = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
    const m = toAscii(key).replace('-', '/').split('/');
    const index = Number(m[1]) - 1;
    return names[index] ? names[index] + ' ' + m[0].replace(/\d/g, d => DIGITS[Number(d)]) : key;
  }

  function monthlyAnswer(ctx) {
    const months = sortedMonths(ctx.expensesByMonth);
    if (!months.length) return 'اطلاعات ماهانهٔ هزینه برای مقایسه ثبت نشده است.';
    if (months.length === 1) return `فقط یک ماه دارای هزینه ثبت شده است: ${monthName(months[0].key)}، ${money(months[0].amount)}. برای تحلیل روند، حداقل دو ماه لازم است.`;
    const prev = months[months.length - 2], last = months[months.length - 1];
    const delta = last.amount - prev.amount;
    const change = prev.amount > 0 ? percent(Math.abs(delta), prev.amount) : 'قابل محاسبه نیست (هزینهٔ ماه قبل صفر بوده است)';
    const direction = delta > 0 ? 'افزایش' : delta < 0 ? 'کاهش' : 'بدون تغییر';
    return [
      '**روند هزینهٔ ماهانه بر اساس داده‌های ثبت‌شده**',
      `${monthName(prev.key)}: ${money(prev.amount)}`,
      `${monthName(last.key)}: ${money(last.amount)}`,
      `تغییر: ${direction} ${money(Math.abs(delta))} (${change} نسبت به ماه قبل).`,
      'این مقایسه فقط جمع هزینه‌های ثبت‌شده را نشان می‌دهد و علت تغییر را مشخص نمی‌کند.'
    ].join('\n');
  }

  function financialAnswer(ctx) {
    const s = ctx.summary || {};
    const assessed = number(s.totalAssessed), collected = number(s.totalCollected);
    const expenses = number(s.totalExpenses), outstanding = number(s.totalOutstanding);
    const gap = collected - expenses;
    const topExpense = Object.entries(ctx.expensesByCategory || {}).map(([name, amount]) => [name, number(amount)]).sort((a, b) => b[1] - a[1])[0];
    const lines = [
      '**خلاصهٔ مدیریتی مدرسه**',
      `مدرسه: ${ctx.school || '—'} | سال تحصیلی: ${ctx.schoolYear || 'نامشخص'}`,
      `دانش‌آموزان: ${number(s.studentCount)} نفر | کلاس‌ها: ${number(s.classCount)} | کارکنان فعال: ${number(s.activeStaffCount)}/${number(s.staffCount)}`,
      `کل مطالبات ثبت‌شده: ${money(assessed)}`,
      `کل دریافتی ثبت‌شده: ${money(collected)} (${percent(collected, assessed)} از مطالبات)`,
      `ماندهٔ مطالبات: ${money(outstanding)} | مبلغ معوق ثبت‌شده: ${money(s.totalOverdue)}`,
      `کل هزینه‌های ثبت‌شده: ${money(expenses)}`,
      `دریافتی منهای هزینه‌های ثبت‌شده: ${money(gap)} (جریان خالص حساب بانکی یا سود مدرسه نیست)`
    ];
    if (topExpense && topExpense[1] > 0) lines.push(`بزرگ‌ترین سرفصل هزینه: ${topExpense[0]}، ${money(topExpense[1])} (${percent(topExpense[1], expenses)} از هزینه‌ها).`);
    const topIncome=Object.entries(ctx.incomeByCategory||{}).map(([name,amount])=>[name,number(amount)]).sort((a,b)=>b[1]-a[1])[0];
    if(topIncome&&topIncome[1]>0)lines.push(`بزرگ‌ترین سرفصل دریافت: ${topIncome[0]}، ${money(topIncome[1])} (${percent(topIncome[1],collected)} از دریافتی‌ها).`);
    if (assessed === 0) lines.push('نکته: برای محاسبهٔ نرخ وصول، مطالبات ثبت‌شده صفر است؛ درصد وصول قابل محاسبه نیست.');
    return lines.join('\n');
  }

  function debtAnswer(question, ctx) {
    const s = ctx.summary || {};
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const owing = students.filter(x => number(x.remaining) > 0).sort((a, b) => number(b.remaining) - number(a.remaining));
    const byClass = new Map();
    owing.forEach(x => {
      const key = String(x.class || 'بدون کلاس');
      const item = byClass.get(key) || { count: 0, amount: 0 };
      item.count++; item.amount += number(x.remaining); byClass.set(key, item);
    });
    const classes = [...byClass.entries()].sort((a, b) => b[1].amount - a[1].amount);
    const lines = [
      '**وضعیت مطالبات بر اساس اطلاعات ثبت‌شده**',
      `دانش‌آموزان دارای مانده: ${faCount(owing.length)} نفر`,
      `کل ماندهٔ مطالبات: ${money(s.totalOutstanding)}`,
      `مبلغ سررسیدگذشتهٔ ثبت‌شده: ${money(s.totalOverdue)}`
    ];
    if (/کلاس|پایه/.test(question) && classes.length) {
      const limit = detailLimit(question, classes.length, 30);
      lines.push('**مانده به تفکیک کلاس**', ...classes.slice(0, limit).map(([name, item], i) => `${i + 1}. ${name}: ${money(item.amount)} (${item.count} دانش‌آموز)`));
    } else if (owing.length) {
      const limit = detailLimit(question, owing.length, 30);
      lines.push('**فهرست دانش‌آموزان بدهکار**', ...owing.slice(0, limit).map((x, i) => `${i + 1}. ${x.student || 'بدون نام'} — ${x.class || 'بدون کلاس'} — مانده ${money(x.remaining)}${number(x.overdue) > 0 ? ' — معوق ' + money(x.overdue) : ''}`));
      if (owing.length > limit) lines.push(`از ${owing.length} دانش‌آموز بدهکار، ${limit} مورد نمایش داده شد؛ برای موارد بیشتر بنویسید «فهرست کامل بدهکاران».`);
    } else {
      lines.push('در داده‌های فعلی ماندهٔ بدهی ثبت نشده است.');
    }
    lines.push('ماندهٔ بدهی با مبلغ معوق یکی نیست؛ معوق فقط بخش دارای سررسید گذشته است.');
    return lines.join('\n');
  }

  function expenseAnswer(question, ctx) {
    const s = ctx.summary || {};
    let entries = Object.entries(ctx.expensesByCategory || {}).map(([name, value]) => [name, number(value)]).sort((a, b) => b[1] - a[1]);
    const category=entries.find(([name])=>normalize(question).includes(normalize(name)));
    if(category) entries=entries.filter(([name])=>name===category[0]);
    const total=category?category[1]:number(s.totalExpenses);
    const lines = ['**تحلیل هزینه‌های ثبت‌شده**', `جمع هزینه‌ها${category?' در سرفصل '+category[0]:''}: ${money(total)}`];
    if (entries.length) {
      const limit = detailLimit(question, entries.length, 30);
      lines.push('**سرفصل‌ها (سهم از کل هزینه)**', ...entries.slice(0, limit).map(([name, value]) => `• ${name}: ${money(value)} — ${percent(value, number(s.totalExpenses))}`));
    } else lines.push('هنوز هزینه‌ای در سرفصل‌ها ثبت نشده است.');
    if (/روند|مقایسه|ماهانه|ماه قبل|ماه های اخیر/.test(question)) lines.push('', monthlyAnswer(ctx));
    if (/حقوق|دستمزد|پرسنل|کارمند|کارکنان|معلم/.test(question)) lines.push(`تعداد کارکنان ثبت‌شده: ${number(s.staffCount)} نفر؛ فعال: ${number(s.activeStaffCount)} نفر.`);
    return lines.join('\n');
  }

  const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const STOP = new Set(['از', 'به', 'در', 'را', 'با', 'برای', 'که', 'چقدر', 'چی', 'چه', 'کدام', 'کن', 'کنه', 'است', 'هست', 'بود', 'شده', 'می', 'شود', 'بده', 'بگو', 'لطفا', 'لطفاً', 'مدرسه', 'ثبت', 'اطلاعات', 'برنامه']);

  function matchingPeriod(date, q, todayDate) {
    const qn = normalize(q || '');
    const d = dateParts(date);
    if (!d || d.m < 1 || d.m > 12 || d.d < 1 || d.d > 31) return false;
    const year = (qn.match(/(?:^|\D)((?:13|14)\d{2})(?:\D|$)/) || [])[1];
    if (year && d.y !== Number(year)) return false;
    const relative = /ماه جاری|این ماه|همین ماه|ماه حاضر|ماه فعلی|ماه گذشته|ماه قبل|ماه پیش/.test(qn);
    if (relative) {
      const today = dateParts(todayDate);
      if (!today || today.m < 1 || today.m > 12) return false;
      let targetYear = today.y, targetMonth = today.m;
      if (/ماه گذشته|ماه قبل|ماه پیش/.test(qn)) {
        targetMonth--;
        if (targetMonth < 1) { targetMonth = 12; targetYear--; }
      }
      return d.y === targetYear && d.m === targetMonth;
    }
    const monthIndex = MONTHS.findIndex(m => qn.includes(normalize(m)));
    return monthIndex < 0 || d.m === monthIndex + 1;
  }

  function personMatches(q, records, key) {
    const rows=(records||[]).map(record=>({record,name:normalize(record&&record[key])})).filter(x=>x.name&&x.name.length>=2);
    const exact=rows.filter(x=>q.includes(x.name));
    if(exact.length)return exact.map(x=>x.record);
    const counts=new Map();
    rows.forEach(x=>x.name.split(' ').forEach(token=>{if(token.length>=3&&!STOP.has(token))counts.set(token,(counts.get(token)||0)+1)}));
    const terms=new Set(q.split(' '));
    const unique=rows.filter(x=>x.name.split(' ').some(token=>token.length>=3&&!STOP.has(token)&&counts.get(token)===1&&terms.has(token)));
    if(unique.length)return unique.map(x=>x.record);
    // نام کوچک مشترک باید همهٔ پرونده‌های منطبق را برگرداند، نه فقط اولین مورد.
    // این مسیر زمانی فعال می‌شود که هیچ تطبیق تک‌واژهٔ یکتا پیدا نشده باشد.
    return rows.filter(x=>x.name.split(' ').some(token=>token.length>=2&&!STOP.has(token)&&terms.has(token))).map(x=>x.record);
  }

  function isStudentProfileQuestion(question) {
    return /پرونده|پروفایل|ریز مالی|وضعیت مالی|حساب مالی|سوابق مالی/.test(question);
  }

  function isEmployeeProfileQuestion(question) {
    return /پرونده|پروفایل|اطلاعات|سوابق|وضعیت|حقوق|دستمزد|مزایا|بیمه|پرداخت/.test(question);
  }

  // نگاشت فرمان صوتی/متنی به گزارش رسمی داخل سامانه.
  function reportIntent(question, ctx) {
    const q = normalize(question || '');
    if (HOLDER_RE.test(holderNorm(question || ''))) return null;
    if (!/گزارش|فهرست|لیست|تراز|خلاصه|آنالیز|بدهکار/.test(q)) return null;
    // «چطور گزارش بگیرم؟» is a how-to question, not a command to open a report.
    if (/چطور|چطوری|چگونه|چجوری|چه جوری|نحوه|راهنما|آموزش|کجا|مراحل|یاد بده|توضیح بده/.test(q)) return null;
    // A question with a concrete filter (month, class, head, person, deleted students) wants the answer itself, not an empty report page.
    if (ctx && typeof ctx === 'object') {
      const specific = monthsIn(q).length || /ماه جاری|این ماه|ماه (?:گذشته|قبل)/.test(q) || resolveClasses(q, ctx).length || /حذف ?شده|حذف ?گردیده/.test(q) && /دانش آموز/.test(q) ||
        findStaff(q, ctx).length && /فیش|حقوق|اطلاعات/.test(q) || (!/سرفصل ها|همه سرفصل/.test(q) && /سرفصل/.test(q) && headIn(q, ctx));
      if (specific) return null;
    }
    const match = (id, label, pattern) => pattern.test(q) ? { id, label } : null;
    return match('od', 'اقساط معوق', /اقساط معوق|قسط معوق|اقساط سررسید گذشته/) ||
      match('db', 'فهرست بدهکاران', /بدهکار|مطالبات|مانده بدهی|کل بدهی/) ||
      match('e', 'گزارش هزینه‌ها', /هزینه|مخارج|خرج/) ||
      match('p', 'گزارش حقوق و دستمزد', /حقوق|دستمزد|فیش حقوق|پرداخت حقوق/) ||
      match('bi', 'لیست بیمه', /بیمه|تامین اجتماعی|تأمین اجتماعی/) ||
      match('st', 'فهرست کارکنان', /کارمند|کارکنان|پرسنل/) ||
      match('dx', 'تراکنش‌های حذف‌شده', /حذف ?شده|حذف ?گردیده/) ||
      match('sl', 'فهرست دانش‌آموزان', /دانش آموز|دانش‌آموز|دانش آموزان|دانش‌آموزان|شاگرد/) ||
      match('h', 'گزارش سرفصل‌ها', /سرفصل/) ||
      match('dx', 'تراکنش‌های حذف‌شده', /حذف شده|حذف‌شده|حذف گردیده/) ||
      match('j', 'گزارش حسابداری و تراز', /تراز|حسابداری|دفتر روزنامه|سند حسابداری/) ||
      match('m', 'خلاصه مدیریتی مالی', /خلاصه مدیریتی|خلاصه مالی|گزارش کلی مالی/) ||
      match('a', 'آنالیز نموداری', /آنالیز|تحلیل نموداری|گزارش مالی/);
  }

  function studentAnswer(student, question) {
    const lines = [
      `**پروندهٔ مالی ${student.student || 'دانش‌آموز'}**`,
      `پایه/کلاس: ${student.class || 'ثبت نشده'}`,
      ...(student.gender ? [`جنسیت: ${student.gender}`] : []),
      ...(student.birthDate && /تولد|سن/.test(question) ? [`تاریخ تولد ثبت‌شده: ${student.birthDate}`] : []),
      ...(student.father && /پدر|نام پدر/.test(question) ? [`نام پدر ثبت‌شده: ${student.father}`] : []),
      ...(student.studentNo && /شماره دانش|شناسه دانش/.test(question) ? [`شماره دانش‌آموزی: ${student.studentNo}`] : []),
      `کل مطالبات: ${money(student.assessed)} | پرداخت‌شده: ${money(student.paid)} | مانده: ${money(student.remaining)}`,
      `مبلغ معوق ثبت‌شده: ${money(student.overdue)}`
    ];
    if (/تلفن|شماره تماس|آدرس|نشانی|کد ملی|نام پدر|تاریخ تولد|شماره دانش/.test(question)) lines.push('اطلاعات تماس، نشانی و شناسه‌های هویتی در دسترس دستیار قرار نمی‌گیرند و نمایش داده نمی‌شوند.');
    const dues = Array.isArray(student.dues) ? student.dues : [];
    if (dues.length) {
      lines.push('**به تفکیک سرفصل**', ...dues.map(d => `• ${d.category}: مطالبه ${money(d.assessed)}، پرداخت ${money(d.paid)}، مانده ${money(d.remaining)}`));
      const installments = dues.flatMap(d => (d.installments || []).map(i => ({ ...i, category: d.category }))).filter(i => i.remaining > 0);
      if (installments.length && /قسط|سررسید|موعد|تاریخ|معوق/.test(question)) {
        const installmentLimit=detailLimit(question,installments.length,12);
        lines.push('**قسط‌های باز**', ...installments.slice(0, installmentLimit).map(i => `• ${i.category} — ${i.label}: مانده ${money(i.remaining)}${i.due ? '، سررسید ' + i.due : '، سررسید ثبت نشده'}`));
      }
    }
    let pays = (Array.isArray(student.dues) ? student.dues.flatMap(d => (d.installments || []).flatMap(i => (i.payments || []).map(p => ({ ...p, category: d.category, installment: i.label })))) : []);
    if (/\d{4}|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|ماه جاری|این ماه|همین ماه|ماه گذشته|ماه قبل|ماه پیش/.test(normalize(question))) pays=pays.filter(p=>matchingPeriod(p.date,question,ctx.today));
    const payLimit=detailLimit(question,pays.length,8); pays=pays.slice(-payLimit).reverse();
    if (pays.length && /پرداخت|دریافت|رسید|تراکنش|واریز/.test(question)) lines.push('**پرداخت‌های ثبت‌شدهٔ اخیر**', ...pays.map(p => `• ${p.date || 'بدون تاریخ'} — ${p.category} — ${money(p.amount)} — ${p.method || 'روش ثبت نشده'}${p.refund ? ' (عودت)' : ''}`));
    if (!dues.length) lines.push('برای این دانش‌آموز ریز مطالبه‌ای در داده‌های قابل‌دسترسی ثبت نشده است.');
    return lines.join('\n');
  }

  function employeeAnswer(employee, context, question) {
    const lines = [`**اطلاعات ثبت‌شدهٔ ${employee.name || 'کارمند'}**`, `سمت: ${employee.position || 'ثبت نشده'} | وضعیت: ${employee.active ? 'فعال' : 'غیرفعال'}`, ...(employee.workingSince && /شروع|استخدام|سابقه/.test(question) ? [`تاریخ شروع: ${employee.workingSince}`] : [])];
    if (/تلفن|آدرس|نشانی|کد ملی|شماره بیمه|حساب|شبا/.test(question)) lines.push('اطلاعات تماس، شناسه‌های هویتی و بانکی از زمینهٔ دستیار حذف شده‌اند و قابل نمایش نیستند.');
    if (/حقوق|دستمزد|مزایا|بیمه|پرداخت/.test(question)) {
      lines.push(`حقوق پایهٔ ماهانهٔ ثبت‌شده: ${money(employee.baseSalary)}`, `مزایای ثابت ثبت‌شده: ${money(employee.allowances)}`, ...(number(employee.responsibility)>0 ? [`حق مسئولیت ثبت‌شده: ${money(employee.responsibility)}`] : []), `وضعیت بیمه: ${employee.insured ? 'مشمول بیمه' : 'غیرمشمول بیمه'}`);
      let pay = (context.expenses || []).filter(x => normalize(x.employee) === normalize(employee.name) && x.payroll);
      if (/\d{4}|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|ماه جاری|این ماه|همین ماه|ماه گذشته|ماه قبل|ماه پیش/.test(normalize(question))) pay=pay.filter(x=>matchingPeriod(x.date,question,context.today));
      const payrollLimit=detailLimit(question,pay.length,6); pay=pay.slice(-payrollLimit);
      const fiches = payrollRows(context).filter(r => normalize(r.employee) === normalize(employee.name)).sort((a, b) => number(b.year) * 13 + number(b.month) - (number(a.year) * 13 + number(a.month)));
      if (fiches.length) lines.push('**فیش‌های حقوقی ثبت‌شده**', ...fiches.slice(0, detailLimit(question, fiches.length, 6)).map(r => `• ${monthName(r.year + '/' + r.month)}: ناخالص ${money(r.gross)}؛ خالص ${money(r.net)}؛ ${r.status === 'paid' ? 'پرداخت‌شده' : 'منتظر پرداخت'}`));
      if (pay.length) lines.push('**فیش/هزینه‌های حقوق ثبت‌شدهٔ اخیر**', ...pay.reverse().map(x => `• ${x.date || 'بدون تاریخ'}: خالص پرداختی ${money(x.payroll.netPaid || x.amount)}؛ حقوق پایه ${money(x.payroll.base)}؛ اضافه‌کار ${money(x.payroll.overtime)}؛ مالیات ${money(x.payroll.tax)}`));
    }
    return lines.join('\n');
  }

  function classAnswer(q, context) {
    const students = Array.isArray(context.students) ? context.students : [];
    if (/دختر|پسر|جنسیت/.test(q)) {
      const girls=students.filter(x=>normalize(x.gender)==='زن').length, boys=students.filter(x=>normalize(x.gender)==='مرد').length, unknown=students.length-girls-boys;
      if (/کلاس|پایه/.test(q) && Array.isArray(context.classes)) { const rows=context.classes.map(c=>{const st=students.filter(x=>x.class===c.name);return `${c.name}: ${st.filter(x=>normalize(x.gender)==='زن').length} دختر، ${st.filter(x=>normalize(x.gender)==='مرد').length} پسر، ${st.length} نفر`;}); return `**آمار جنسیتی دانش‌آموزان**\nکل: ${students.length} نفر؛ دختر: ${girls}؛ پسر: ${boys}؛ جنسیت ثبت‌نشده: ${unknown}\n\n${rows.join('\n')}`; }
      return `**آمار جنسیتی دانش‌آموزان**\nدختر: ${faCount(girls)} نفر\nپسر: ${faCount(boys)} نفر\nجنسیت ثبت‌نشده: ${faCount(unknown)} نفر\nمجموع: ${faCount(students.length)} نفر`;
    }
    if (/فهرست|اسامی|نام دانش/.test(q) && /دانش آموز|کلاس|پایه/.test(q) && !/بدهکار|پرداخت|بدهی/.test(q)) {
      const names=students.slice();
      const selected=names.filter(x=>context.classes?.some(c=>q.includes(normalize(c.name))&&x.class===c.name));
      const list=selected.length?selected:names; const limit=detailLimit(q,list.length,80); return `**فهرست دانش‌آموزان (${list.length} نفر)**\n`+list.slice(0,limit).map((x,i)=>`${i+1}. ${x.student} — ${x.class}`).join('\n')+(list.length>limit?`\n\n${limit} مورد از ${list.length} مورد نمایش داده شد.`:'');
    }
    const classNames = [...new Set((context.classes||[]).map(x=>String(x.name||'')).filter(Boolean).concat(students.map(x=>String(x.class||'')).filter(Boolean)))];
    let selected = classNames.filter(name => q.includes(normalize(name)));
    if (!selected.length && /هر کلاس|به تفکیک کلاس|همه کلاس|همهٔ کلاس/.test(q)) selected=classNames;
    if (!selected.length && /کلاس|پایه/.test(q)) {
      const gradeWords = ['اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم', 'یازدهم', 'دوازدهم'];
      const grade = gradeWords.find(word => q.includes(normalize(word)));
      if (grade) selected = classNames.filter(name => normalize(name).includes(normalize(grade)));
    }
    if (!selected.length) return null;
    const groups = selected.map(name => {
      const rows = students.filter(x => x.class === name);
      return { name, rows, assessed: rows.reduce((a,x) => a + number(x.assessed),0), paid: rows.reduce((a,x) => a + number(x.paid),0), remaining: rows.reduce((a,x) => a + number(x.remaining),0), overdue: rows.reduce((a,x) => a + number(x.overdue),0) };
    });
    const lines = ['**آمار ثبت‌شده به تفکیک کلاس**', ...groups.map(g => `${g.name}: ${g.rows.length} دانش‌آموز؛ مطالبه ${money(g.assessed)}؛ دریافتی ${money(g.paid)}؛ مانده ${money(g.remaining)}؛ معوق ${money(g.overdue)}`)];
    if (/اسامی|نام دانش|چه کسانی|فهرست/.test(q)) groups.forEach(g => lines.push(`**دانش‌آموزان ${g.name}:**`, ...g.rows.map(x => `• ${x.student} — مانده ${money(x.remaining)}`)));
    return lines.join('\n');
  }

  /* ===== «لیست بیمه آذر» / «مالیات مهر» — answered from the payroll slips, never from the transaction list ===== */
  const MONTH_NO = { 'فروردین': 1, 'اردیبهشت': 2, 'خرداد': 3, 'تیر': 4, 'مرداد': 5, 'شهریور': 6, 'مهر': 7, 'آبان': 8, 'آذر': 9, 'دی': 10, 'بهمن': 11, 'اسفند': 12 };
  const MONTH_FA = Object.keys(MONTH_NO);
  function insuranceAnswer(question, ctx) {
    const q = normalize(question);
    const wantsTax = /مالیات/.test(q) && !/بیمه|تامین اجتماعی|تأمین اجتماعی/.test(q);
    if (!/بیمه|تامین اجتماعی|تأمین اجتماعی|مالیات/.test(q)) return null;
    const slips = Array.isArray(ctx.payrollSlips) ? ctx.payrollSlips : [];
    const title = wantsTax ? 'مالیات حقوق' : 'بیمه کارکنان';
    const fa = n => String(n).replace(/\d/g, d => DIGITS[Number(d)]);
    const monthWord = MONTH_FA.find(m => new RegExp('(^| )' + m + '( |$)').test(q));
    const yearMatch = String(question).replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).match(/\b(13\d{2}|14\d{2})\b/);
    let month = monthWord ? MONTH_NO[monthWord] : 0, year = yearMatch ? Number(yearMatch[1]) : 0;
    const have = slips.filter(x => x.paid);
    if (!month && have.length) { const last = have.slice().sort((a, b) => (a.year * 13 + a.month) - (b.year * 13 + b.month)).pop(); month = last.month; year = year || last.year; }
    if (month && !year) { const cand = have.filter(x => x.month === month).map(x => x.year); year = cand.length ? Math.max(...cand) : (have.length ? Math.max(...have.map(x => x.year)) : 0); }
    const label = month ? `${MONTH_FA[month - 1]} ${year ? fa(year) : ''}`.trim() : '';
    const rows = have.filter(x => x.month === month && (!year || x.year === year));
    const insured = (ctx.staff || []).filter(x => x.active !== false && x.insured !== false).length;
    if (!rows.length) {
      const months = [...new Set(have.map(x => `${MONTH_FA[x.month - 1]} ${fa(x.year)}`))];
      return `**${wantsTax ? 'مالیات' : 'لیست بیمه'}${label ? ' — ' + label : ''}**\nبرای این ماه فیش حقوقیِ پرداخت‌شده‌ای ثبت نشده است، پس ${wantsTax ? 'مالیاتی' : 'لیست بیمه‌ای'} هم قابل محاسبه نیست.` + (months.length ? `\nماه‌هایی که فیش پرداخت‌شده دارند: ${months.join('، ')}.` : '\nهنوز هیچ فیش حقوقی تأییدشده‌ای در برنامه نیست.') + (wantsTax ? '' : `\nتعداد کارکنان مشمول بیمه: ${fa(insured)} نفر.`) + '\nمسیر ثبت: حقوق، بیمه، مالیات ← پرداخت حقوق و دستمزد.';
    }
    const sum = k => rows.reduce((a, x) => a + (Number(x[k]) || 0), 0);
    const lists = (ctx.insuranceLists || []).filter(l => l.kind === (wantsTax ? 'tax' : 'ins') && l.month === month && (!year || l.year === year));
    const lines = [`**${wantsTax ? 'لیست مالیات حقوق' : 'لیست بیمه کارکنان'} — ${label}**`, `تعداد کارکنان در لیست: ${fa(rows.length)} نفر`];
    if (wantsTax) {
      lines.push(`جمع مالیات: ${money(sum('tax'))}`);
      rows.forEach((x, i) => lines.push(`${fa(i + 1)}. ${x.employee}: مالیات ${money(x.tax)}`));
    } else {
      const emp = sum('employeeInsurance'), er = sum('employerInsurance'), un = sum('unemploymentInsurance');
      lines.push(`سهم کارمند: ${money(emp)} | سهم کارفرما: ${money(er)} | بیمهٔ بیکاری: ${money(un)}`, `جمع حق بیمه: ${money(emp + er + un)}`);
      rows.forEach((x, i) => lines.push(`${fa(i + 1)}. ${x.employee}: کارمند ${money(x.employeeInsurance)} + کارفرما ${money(x.employerInsurance)} + بیکاری ${money(x.unemploymentInsurance)} = ${money((Number(x.employeeInsurance) || 0) + (Number(x.employerInsurance) || 0) + (Number(x.unemploymentInsurance) || 0))}`));
    }
    lines.push(lists.length ? `وضعیت: لیست این ماه تأیید و پرداخت شده است${lists[0].doc ? ' (سند ' + fa(lists[0].doc) + ')' : ''}.` : 'وضعیت: لیست این ماه هنوز تأیید و پرداخت نشده است؛ از «حقوق، بیمه، مالیات ← ' + (wantsTax ? 'لیست مالیات' : 'لیست بیمه کارکنان') + '» بسازید.');
    if (!wantsTax) lines.push('گزارش رسمی قابل چاپ و خروجی Excel: گزارشات ← لیست بیمه.');
    return lines.join('\n');
  }

  function transactionsAnswer(q, context) {
    const wantsExpenses = /هزینه|خرج|مخارج|مصرف|حقوق|دستمزد/.test(q);
    const wantsIncome = /درآمد|دریافت|واریز|شهریه|پرداخت/.test(q);
    const both = !wantsExpenses && !wantsIncome;
    const sources = [];
    if (wantsExpenses || both) (context.expenses || []).forEach(x => sources.push({ type: 'هزینه', date: x.date, amount: x.amount, category: x.category, detail: x.employee ? 'کارمند: ' + x.employee : '' }));
    if (wantsIncome || both) (context.payments || []).forEach(x => sources.push({ type: x.refund ? 'عودت' : 'دریافت', date: x.date, amount: x.amount, category: x.category, detail: [x.student, x.class, x.method].filter(Boolean).join(' — ') }));
    let rows = sources.filter(x => matchingPeriod(x.date, q, context.today));
    const cats = [...new Set(rows.map(x => x.category).filter(Boolean))];
    const cat = cats.find(x => q.includes(normalize(x)));
    if (cat) rows = rows.filter(x => x.category === cat);
    const methods = ['نقد', 'واریز به حساب', 'کارت به کارت', 'کارت خوان'];
    const method = methods.find(x => q.includes(normalize(x)));
    if (method) rows = rows.filter(x => normalize(x.detail).includes(normalize(method)));
    const classNames=[...(context.classes||[]).map(x=>x.name||''),...((context.students||[]).map(x=>x.class||''))].filter(Boolean);
    const className=classNames.find(name=>q.includes(normalize(name)));
    if(className) rows=rows.filter(x=>normalize(x.detail).includes(normalize(className)));
    if (!rows.length) return null;
    const total = rows.reduce((a,x) => a + (x.type==='عودت'?-number(x.amount):number(x.amount)),0);
    const title = wantsExpenses ? 'هزینه‌های ثبت‌شده' : wantsIncome ? 'دریافت‌های ثبت‌شده' : 'تراکنش‌های ثبت‌شده';
    const lines = [`**${title}**`, `تعداد موارد منطبق: ${rows.length} | جمع مبالغ ثبت‌شده: ${money(total)}`];
    const limit = detailLimit(q, rows.length, 30);
    rows.slice(-limit).reverse().forEach(x => lines.push(`• ${x.date || 'بدون تاریخ'} — ${x.type} — ${x.category || 'سایر'} — ${money(x.amount)}${x.detail ? ' — ' + x.detail : ''}`));
    if (rows.length > limit) lines.push(`${limit} مورد اخیر از ${rows.length} مورد نمایش داده شد؛ برای دریافت همهٔ موارد بنویسید «فهرست کامل تراکنش‌ها».`);
    return lines.join('\n');
  }


  // ===== Reminder / forecast / payroll intelligence (added in 1.9.8) =====
  // Exact Jalali day serial: differences between two serials are real day counts.
  function jSerial(value) {
    const m = toAscii(value || '').replace(/-/g, '/').split('/').map(Number);
    if (m.length < 3 || !m[0] || !m[1] || !m[2]) return null;
    const y = m[0] + 1595;
    return -355668 + 365 * y + Math.floor(y / 33) * 8 + Math.floor(((y % 33) + 3) / 4) + m[2] + (m[1] < 7 ? (m[1] - 1) * 31 : (m[1] - 7) * 30 + 186);
  }

  function installmentRows(ctx) {
    const rows = [];
    (ctx.students || []).forEach(st => (st.dues || []).forEach(d => (d.installments || []).forEach(i => {
      const remaining = number(i.remaining), due = toAscii(i.due || '').replace(/-/g, '/'), serial = jSerial(due);
      if (remaining > 0 && serial != null) rows.push({ student: st.student || 'بدون نام', class: st.class || '', category: d.category || 'شهریه', label: i.label || '', remaining, due, serial });
    })));
    return rows;
  }

  function daysWindow(q) {
    const n = q.match(/(\d+)\s*(?:روز|روزه)/);
    if (n) return { days: Math.min(366, Number(n[1])), label: `${faCount(Number(n[1]))} روز آینده` };
    if (/امروز/.test(q)) return { days: 0, label: 'امروز' };
    if (/فردا/.test(q)) return { days: 1, label: 'تا فردا' };
    if (/دو هفته|۲ هفته|2 هفته/.test(q)) return { days: 14, label: 'دو هفتهٔ آینده' };
    if (/هفته/.test(q)) return { days: 7, label: 'هفتهٔ آینده' };
    if (/ماه/.test(q)) return { days: 30, label: 'ماه آینده (۳۰ روز)' };
    return { days: 14, label: 'دو هفتهٔ آینده' };
  }

  function dueSoonAnswer(q, ctx) {
    const today = jSerial(ctx.today);
    if (today == null) return 'تاریخ امروز در زمینهٔ دستیار موجود نیست؛ برنامه را به‌روزرسانی کنید تا اقساط نزدیک سررسید قابل محاسبه شود.';
    const w = daysWindow(q);
    const rows = installmentRows(ctx).filter(r => r.serial >= today && r.serial <= today + w.days).sort((a, b) => a.serial - b.serial);
    if (!rows.length) return `**اقساط ${w.label}**\nقسط پرداخت‌نشده‌ای با سررسید در این بازه ثبت نشده است.`;
    const total = rows.reduce((a, r) => a + r.remaining, 0), people = new Set(rows.map(r => r.student)).size;
    const limit = detailLimit(q, rows.length, 25);
    const lines = [`**اقساط پرداخت‌نشدهٔ ${w.label}**`, `تعداد قسط: ${faCount(rows.length)} | تعداد دانش‌آموز: ${faCount(people)} | جمع مبلغ: ${money(total)}`];
    rows.slice(0, limit).forEach(r => { const left = r.serial - today; lines.push(`• ${r.student}${r.class ? ' (' + r.class + ')' : ''} — ${r.label || r.category} — ${money(r.remaining)} — سررسید ${r.due} (${left === 0 ? 'امروز' : faCount(left) + ' روز دیگر'})`); });
    if (rows.length > limit) lines.push(`${faCount(limit)} مورد از ${faCount(rows.length)} مورد نمایش داده شد؛ برای فهرست بیشتر بنویسید «فهرست کامل اقساط نزدیک سررسید».`);
    lines.push('برای یادآوری به اولیا از بخش «پیام به اولیا» استفاده کنید.');
    return lines.join('\n');
  }

  function agingAnswer(q, ctx) {
    const today = jSerial(ctx.today);
    if (today == null) return 'تاریخ امروز در زمینهٔ دستیار موجود نیست؛ برنامه را به‌روزرسانی کنید تا سن بدهی قابل محاسبه شود.';
    const late = installmentRows(ctx).filter(r => r.serial < today).map(r => ({ ...r, late: today - r.serial }));
    if (!late.length) return '**سن بدهی‌های معوق**\nقسط معوقی (با سررسید گذشته) در داده‌ها ثبت نشده است.';
    const buckets = [['۱ تا ۳۰ روز', 1, 30], ['۳۱ تا ۶۰ روز', 31, 60], ['۶۱ تا ۹۰ روز', 61, 90], ['بیش از ۹۰ روز', 91, 1e9]];
    const total = late.reduce((a, r) => a + r.remaining, 0);
    const lines = ['**سن بدهی‌های معوق (از روز سررسید)**', `کل معوق: ${money(total)} در ${faCount(late.length)} قسط`];
    buckets.forEach(([name, lo, hi]) => { const g = late.filter(r => r.late >= lo && r.late <= hi), sum = g.reduce((a, r) => a + r.remaining, 0); lines.push(`• ${name}: ${faCount(g.length)} قسط — ${money(sum)} (${percent(sum, total)})`); });
    const worst = late.slice().sort((a, b) => b.late - a.late).slice(0, detailLimit(q, late.length, 5));
    lines.push('**قدیمی‌ترین اقساط معوق**', ...worst.map(r => `• ${r.student} — ${money(r.remaining)} — ${faCount(r.late)} روز تأخیر (سررسید ${r.due})`));
    return lines.join('\n');
  }

  function forecastAnswer(q, ctx) {
    const today = jSerial(ctx.today);
    if (today == null) return 'تاریخ امروز در زمینهٔ دستیار موجود نیست؛ برنامه را به‌روزرسانی کنید تا پیش‌بینی وصول قابل محاسبه شود.';
    const rows = installmentRows(ctx), overdue = rows.filter(r => r.serial < today);
    const map = new Map();
    rows.filter(r => r.serial >= today).forEach(r => { const key = r.due.split('/').slice(0, 2).map(x => x.padStart(2, '0')).join('/'); const it = map.get(key) || { count: 0, sum: 0 }; it.count++; it.sum += r.remaining; map.set(key, it); });
    const months = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 6);
    const lines = ['**پیش‌بینی وصول بر پایهٔ سررسید اقساط ثبت‌شده**', 'این اعداد «مبلغ سررسیدشونده» است، نه تضمین وصول؛ پرداخت واقعی ممکن است دیرتر یا کمتر باشد.'];
    if (overdue.length) lines.push(`• معوق تا امروز: ${faCount(overdue.length)} قسط — ${money(overdue.reduce((a, r) => a + r.remaining, 0))}`);
    if (!months.length) lines.push('قسط پرداخت‌نشدهٔ آینده‌ای ثبت نشده است.');
    months.forEach(([key, it]) => lines.push(`• ${monthName(key)}: ${faCount(it.count)} قسط — ${money(it.sum)}`));
    return lines.join('\n');
  }

  function payrollRows(ctx) { return Array.isArray(ctx.payroll) ? ctx.payroll : []; }

  function payrollMonthAnswer(q, ctx) {
    const rows = payrollRows(ctx);
    if (!rows.length) return null;
    const mi = MONTHS.findIndex(m => q.includes(normalize(m)));
    const year = (q.match(/(?:^|\D)((?:13|14)\d{2})(?:\D|$)/) || [])[1];
    let pick = rows.filter(r => (mi < 0 || number(r.month) === mi + 1) && (!year || String(r.year) === year));
    if (mi < 0 && !year) { const last = rows.slice().sort((a, b) => number(a.year) * 13 + number(a.month) - (number(b.year) * 13 + number(b.month))).pop(); pick = rows.filter(r => r.year === last.year && r.month === last.month); }
    if (!pick.length) return 'فیش حقوقی ثبت‌شده‌ای برای این ماه پیدا نشد.';
    const g = pick.reduce((a, r) => a + number(r.gross), 0), n = pick.reduce((a, r) => a + number(r.net), 0), paid = pick.filter(r => r.status === 'paid').length;
    const head = pick[0], title = monthName(`${head.year}/${head.month}`);
    const lines = [`**فیش‌های حقوقی ${title}**`, `تعداد فیش: ${faCount(pick.length)} (پرداخت‌شده: ${faCount(paid)}، منتظر پرداخت: ${faCount(pick.length - paid)})`, `جمع ناخالص: ${money(g)} | جمع خالص قابل پرداخت: ${money(n)}`];
    pick.slice(0, detailLimit(q, pick.length, 25)).forEach(r => lines.push(`• ${r.employee || 'کارمند'} — خالص ${money(r.net)} — ${r.status === 'paid' ? 'پرداخت‌شده' : 'منتظر پرداخت'}`));
    return lines.join('\n');
  }

  function payrollOverviewAnswer(q, ctx) {
    const staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    const slips = payrollRows(ctx);
    if (!staff.length && !slips.length) return '**وضعیت حقوق و کارکنان**\nهنوز کارمند یا فیش حقوقی در برنامه ثبت نشده است.';
    const active = staff.filter(x => x.active !== false), inactive = staff.length - active.length;
    const lines = ['**وضعیت حقوق و کارکنان**', `کارکنان ثبت‌شده: ${faCount(staff.length)} نفر`, `کارکنان فعال: ${faCount(active.length)} نفر`, `کارکنان غیرفعال: ${faCount(inactive)} نفر`];
    const pos = new Map();
    active.forEach(x => { const k = x.position || 'سمت ثبت نشده'; pos.set(k, (pos.get(k) || 0) + 1); });
    if (pos.size) lines.push('', '**کارکنان فعال به تفکیک سمت**', ...[...pos.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `• ${k}: ${faCount(v)} نفر`));
    const base = active.map(x => number(x.baseSalary)).filter(v => v > 0);
    if (base.length) {
      const sum = base.reduce((a, b) => a + b, 0);
      lines.push('', '**حقوق پایهٔ کارکنان فعال**', `جمع حقوق پایهٔ ماهانه: ${money(sum)}`, `میانگین حقوق پایه: ${money(sum / base.length)}`);
      if (base.length < active.length) lines.push(`(برای ${faCount(active.length - base.length)} نفر حقوق پایه ثبت نشده است.)`);
    } else if (active.length) lines.push('', 'حقوق پایه برای کارکنان ثبت نشده است.');
    if (slips.length) {
      const key = r => number(r.year) * 13 + number(r.month);
      const last = slips.slice().sort((a, b) => key(a) - key(b)).pop();
      const pick = slips.filter(r => key(r) === key(last));
      const paid = pick.filter(r => r.status === 'paid').length;
      const gross = pick.reduce((a, r) => a + number(r.gross), 0), net = pick.reduce((a, r) => a + number(r.net), 0);
      lines.push('', `**آخرین ماه دارای فیش حقوقی: ${monthName(`${last.year}/${last.month}`)}**`, `تعداد فیش: ${faCount(pick.length)}`, `پرداخت‌شده: ${faCount(paid)} | منتظر پرداخت: ${faCount(pick.length - paid)}`.replace(' | ', '، '), `جمع ناخالص: ${money(gross)}`, `جمع خالص قابل پرداخت: ${money(net)}`);
      const unpaidAll = slips.filter(r => r.status !== 'paid');
      if (unpaidAll.length) lines.push(`فیش‌های پرداخت‌نشدهٔ همهٔ ماه‌ها: ${faCount(unpaidAll.length)} فیش، جمع خالص ${money(unpaidAll.reduce((a, r) => a + number(r.net), 0))}`);
    } else lines.push('', 'هنوز فیش حقوقی ثبت نشده است.');
    lines.push('', 'برای جزئیات بنویسید: «فیش‌های حقوقی مهر»، «میانگین حقوق معلمان» یا نام یک کارمند.');
    return lines.join('\n');
  }

  function pendingAnswer(ctx) {
    const rows = Array.isArray(ctx.pending) ? ctx.pending : [];
    if (!rows.length) return '**کارتابل هزینه‌ها**\nسندی در انتظار تأیید پرداخت نیست.';
    const total = rows.reduce((a, r) => a + number(r.amount), 0);
    return ['**کارتابل هزینه‌ها (منتظر تأیید پرداخت)**', `تعداد: ${faCount(rows.length)} | جمع مبلغ: ${money(total)}`, ...rows.slice(0, 30).map(r => `• ${r.date || 'بدون تاریخ'} — ${r.title || 'هزینه'} — ${money(r.amount)}`), 'تأیید پرداخت فقط در نسخهٔ ویندوز انجام می‌شود.'].join('\n');
  }

  // Typos: names within one edit (two for long tokens) still match.
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  function fuzzyPeople(q, records, key) {
    const terms = q.split(' ').filter(x => x.length >= 5 && !STOP.has(x));
    if (!terms.length) return [];
    return (records || []).filter(r => {
      const tokens = normalize(r && r[key]).split(' ').filter(t => t.length >= 3);
      if (tokens.length < 2) return false;
      const hits = tokens.filter(tok => terms.some(term => tok === term || (tok.length >= 5 && editDistance(tok, term, 1) <= 1)));
      return hits.length >= 2 && hits.length === tokens.length;
    });
  }

  // Follow-up questions ("بدهی‌اش چقدر است؟") reuse the last person mentioned earlier in the chat.
  function lastPersonFromHistory(history, currentQ, ctx) {
    const items = Array.isArray(history) ? history.slice().reverse() : [];
    for (const m of items) {
      if (!m || m.role !== 'user' || !m.text) continue;
      const hq = normalize(m.text);
      if (!hq || hq === currentQ) continue;
      const st = personMatches(hq, ctx.students || [], 'student');
      if (st.length === 1) return st[0].student;
      const sf = personMatches(hq, ctx.staff || [], 'name');
      if (sf.length === 1) return sf[0].name;
    }
    return '';
  }

  const FOLLOW_UP = /(?:^| )(?:ایشان|او|اون|اونو|همین (?:دانش آموز|کارمند|نفر|بچه|معلم)|بدهی ?اش|بدهیش|اقساط ?ش|اقساطش|قسط ?هاش|پرداخت ?هاش|پرداختیش|حقوق ?ش|حقوقش)(?: |$)/;

  function capabilities() {
    return 'من دستیار هوشمند مدرسه‌یار هستم و بدون اینترنت از روی اطلاعات ثبت‌شده پاسخ می‌دهم. نمونه کارهایی که بلدم:\n• پروندهٔ مالی هر دانش‌آموز و اقساطش («بدهی علی رضایی»)\n• اقساط نزدیک سررسید («اقساط این هفته»، «۱۰ روز آینده»)\n• سن بدهی‌های معوق («تحلیل معوقات»)\n• پیش‌بینی وصول ماه‌های آینده\n• بدهی هر کلاس، بیشترین بدهکاران، روند درآمد و هزینه\n• فیش حقوقی هر کارمند در هر ماه («فیش آذر مریم حسینی»)، اطلاعات شخصی و شغلی کارکنان\n• فهرست دانش‌آموزان هر کلاس، تعداد کلاس‌ها و دانش‌آموزان حذف‌شده\n• جمع هزینه‌ها و دریافتی‌های یک ماه («هزینه‌های آبان»، «ماه جاری»)، گزارش هر سرفصل و شهریهٔ هر کلاس\n• موجودی و وضعیت هر حساب بانکی یا صندوق\n• راهنمای کار با برنامه: ثبت و ویرایش، پشتیبان‌گیری، بازیابی، خام کردن، فعال‌سازی، ارتباط با پشتیبان و رفع مشکلات («چطور پشتیبان بگیرم؟»)\n• کارتابل هزینه‌های منتظر تأیید\nپرسش بعدی را می‌توانید کوتاه بپرسید؛ مثلاً «بدهی‌اش چقدر است؟» برای همان فرد قبلی.';
  }

  // ===== Query engine: filters (class, gender, payment status, amount, nth installment, phone) + aggregation =====
  const WORD_NUM = { یک: 1, دو: 2, سه: 3, چهار: 4, پنج: 5, شش: 6, هفت: 7, هشت: 8, نه: 9, ده: 10, پانزده: 15, بیست: 20, سی: 30, چهل: 40, پنجاه: 50, شصت: 60, هفتاد: 70, هشتاد: 80, نود: 90, صد: 100, دویست: 200, سیصد: 300, پانصد: 500 };
  const ORDINALS = { اول: 1, دوم: 2, سوم: 3, چهارم: 4, پنجم: 5, ششم: 6, هفتم: 7, هشتم: 8, نهم: 9, دهم: 10, یکم: 1 };

  function prepQuestion(question) { return normalize(toAscii(question).replace(/(\d)[,٬](?=\d{3}(?:\D|$))/g, '$1')); }

  function parseAmount(q) {
    const word = Object.keys(WORD_NUM).join('|');
    const m = q.match(new RegExp('(بالای|بیش از|بیشتر از|بیشتر|بزرگتر از|حداقل|زیر|کمتر از|کمتر|حداکثر)\\s*(\\d+(?:\\.\\d+)?|' + word + ')\\s*(میلیارد|میلیون|هزار)?\\s*(تومان|ریال)?'));
    if (!m) return null;
    const base = /^\d/.test(m[2]) ? Number(m[2]) : WORD_NUM[m[2]];
    const mult = { میلیارد: 1e9, میلیون: 1e6, هزار: 1e3 }[m[3]] || 1;
    if (!m[3] && !m[4] && base < 10000) return null; // "بالای ۵" is not an amount
    const unit = m[4] === 'تومان' ? 10 : 1;
    const gt = /بالای|بیش|بیشتر|بزرگتر|حداقل/.test(m[1]);
    return { op: gt ? 'gt' : 'lt', value: base * mult * unit, text: m[0], inclusive: /حداقل|حداکثر/.test(m[1]), toman: m[4] === 'تومان' };
  }

  function classFilterOf(q, ctx) {
    const names = [...new Set((ctx.students || []).map(x => x.class).filter(Boolean))];
    if (!names.length) return null;
    const words = new Set(q.split(' '));
    const toks = n => normalize(n).split(' ').filter(x => x && x !== '-');
    const explicitClass = /(?:^| )(?:پایه|کلاس)(?: |$)/.test(q);
    let hit = names.filter(n => { const t = toks(n); return t.length > 1 && t.every(x => words.has(x)) || t.length === 1 && explicitClass && words.has(t[0]); });
    if (hit.length) return { label: hit.join('، '), match: c => hit.includes(c) };
    const grades = [...new Set(names.map(n => n.split(' - ')[0]))];
    hit = grades.filter(g => { const t = toks(g); return t.length > 1 && t.every(x => words.has(x)) || t.length === 1 && explicitClass && words.has(t[0]); });
    if (!hit.length) {
      const ord = Object.keys(ORDINALS).find(o => new RegExp('(?:پایه|کلاس) ' + o + '(?: |$)').test(q));
      if (ord) hit = grades.filter(g => toks(g).includes(ord));
    }
    const num = q.match(/کلاس (\d+)(?: |$)/);
    if (hit.length) return { label: hit.join('، '), match: c => hit.includes(c.split(' - ')[0]) && (!num || toks(c).includes(num[1])) };
    if (num) return { label: 'کلاس ' + faCount(num[1]), match: c => toks(c).includes(num[1]) && toks(c).includes('کلاس') };
    return null;
  }

  function parseStudentQuery(q, ctx) {
    const f = { filters: [], pred: [], scope: [] };
    const amt = parseAmount(q);
    const cf = classFilterOf(q, ctx);
    if (cf) { f.filters.push('کلاس: ' + cf.label); const cp = x => cf.match(x.class || ''); f.pred.push(cp); f.scope.push(cp); }
    if (/(?:^| )(?:دختر|دختران|دخترها|خانم)(?: |$)/.test(q)) { f.filters.push('دختر'); const gp = x => normalize(x.gender) === 'زن'; f.pred.push(gp); f.scope.push(gp); f.gender = true; }
    else if (/(?:^| )(?:پسر|پسران|پسرها|آقا)(?: |$)/.test(q)) { f.filters.push('پسر'); const gp = x => normalize(x.gender) === 'مرد'; f.pred.push(gp); f.scope.push(gp); f.gender = true; }
    const ordMatch = q.match(/(?:قسط (اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|\d+)|(اول|دوم|سوم|چهارم|پنجم|ششم|هفتم)(?:ین)? قسط)/);
    if (ordMatch && /نپرداخت|نداده|پرداخت نکرده|نکرده|بدهکار|مانده|باقی/.test(q)) {
      const raw = ordMatch[1] || ordMatch[2], idx = (/^\d+$/.test(raw) ? Number(raw) : ORDINALS[raw]) - 1;
      f.filters.push('قسط ' + faCount(idx + 1) + ' پرداخت‌نشده');
      f.pred.push(x => (x.dues || []).some(d => d.installments && d.installments[idx] && number(d.installments[idx].remaining) > 0));
      f.inst = true;
    } else if (/بدون بدهی|بدهی ندار|بی ?بدهی|تسویه|کامل پرداخت|همه شهریه را داده|تمام شهریه|کامل داده|شهریه را کامل/.test(q)) {
      f.filters.push('تسویه‌شده'); f.pred.push(x => number(x.assessed) > 0 && number(x.remaining) <= 0); f.status = 'settled';
    } else if (/هیچ پرداختی|پرداختی نداشته|هنوز.*(?:نپرداخته|نداده)|هیچی نداده|بدون پرداخت|هیچ مبلغی/.test(q)) {
      f.filters.push('بدون هیچ پرداختی'); f.pred.push(x => number(x.assessed) > 0 && number(x.paid) <= 0); f.status = 'nopay';
    } else if (/نصف|نیمی از|بخشی از|قسمتی از|بخشی/.test(q) && /داده|پرداخت/.test(q)) {
      f.filters.push('پرداخت جزئی'); f.pred.push(x => number(x.paid) > 0 && number(x.remaining) > 0); f.status = 'partial';
    }
    if (/معوق|سررسید گذشته|عقب افتاده|تاخیر|تأخیر|دیرکرد/.test(q)) { f.filters.push('دارای مبلغ معوق'); f.pred.push(x => number(x.overdue) > 0); f.overdue = true; }
    if (/بدهکار|بدهی دار|مانده دار|بدهکارند/.test(q) && !f.status && !f.inst) { f.filters.push('دارای بدهی'); f.pred.push(x => number(x.remaining) > 0); f.debtor = true; }
    if (/(?:بدون|بی|نداشتن|ندارند|ندارد|ثبت نشده).*(?:شماره|موبایل|تلفن|همراه)|(?:شماره|موبایل|تلفن).*(?:ندارند|ندارد|ثبت نشده)/.test(q)) {
      f.filters.push('بدون شمارهٔ همراه ولی'); f.pred.push(x => x.hasPhone === false); f.phone = true;
    }
    if (amt) {
      const useOverdue = f.overdue && !/مانده|بدهی کل/.test(q);
      const usePaid = /پرداختی|پرداخت کرده|داده اند|دریافتی/.test(q);
      const key = usePaid ? 'paid' : useOverdue ? 'overdue' : 'remaining';
      const word = { paid: 'پرداختی', overdue: 'معوق', remaining: 'مانده' }[key];
      const comparator = amt.op === 'gt'
        ? (amt.inclusive ? ' حداقل ' : ' بیشتر از ')
        : (amt.inclusive ? ' حداکثر ' : ' کمتر از ');
      f.filters.push(word + comparator + money(amt.value));
      f.pred.push(x => amt.op === 'gt' ? (amt.inclusive ? number(x[key]) >= amt.value : number(x[key]) > amt.value) : (amt.inclusive ? number(x[key]) <= amt.value : number(x[key]) < amt.value && number(x[key]) > 0));
      f.amount = amt;
    }
    if ((/کمترین|پایین ترین|بیشترین|بالاترین|بدهکارترین/.test(q)) && !f.status && !f.debtor && !f.inst && /بدهی|بدهکار|مانده/.test(q)) { f.filters.push('دارای بدهی'); f.pred.push(x => number(x.remaining) > 0); f.debtor = true; }
    f.cue = f.filters.length > 0;
    // aggregation & ordering
    f.agg = /میانگین|متوسط/.test(q) ? 'avg' : /چند نفر|چند تا|چندتا|تعداد|چند دانش آموز|چند بدهکار/.test(q) ? 'count' : /(?:^| )(?:جمع|مجموع)(?: |$)|کل (?:بدهی|مانده|مطالبات|معوق)|چقدر (?:بدهکار|بدهی|مانده)/.test(q) && !/فهرست|لیست|اسامی|کدام|کی ها|چه کسانی|کیا/.test(q) ? 'sum' : 'list';
    f.low = /کمترین|پایین ترین|کم بدهی ترین/.test(q);
    f.high = /بیشترین|بالاترین|بدهکارترین|پربدهی|بیشتر بدهکار/.test(q);
    const am = amt ? q.replace(amt.text, ' ') : q;
    const tn = am.match(/(?:^| )(\d{1,3})\s*(?:نفر\s*)?(?:از\s*)?(?:بدهکار(?:ان|ها)?|دانش آموز(?:ان)?|نفر)?\s*(?:اول|برتر|بیشترین|کمترین|بالا|آخر)(?: |$)/) || am.match(/(?:اولین|بیشترین|کمترین|برترین|آخرین)\s*(\d{1,3})\s*(?:نفر|بدهکار|دانش آموز)/) || am.match(/(?:بدهکار|دانش آموز)(?:ان|ها)?\s*(?:اول|برتر)\s*(\d{1,3})(?: |$)/);
    const plural = /دانش آموزان|بدهکاران|بدهکار ها|بدهکارها|شاگردان|کسانی|کسایی|چه کسانی|کیا|نفرها/.test(q);
    f.top = tn ? Number(tn[1]) : (f.high || f.low ? (plural ? 10 : 1) : 0);
    f.sortKey = /پرداخت(?:ی)? (?:بیشتر|بالا)|بیشترین پرداخت|بیشترین دریافت/.test(q) ? 'paid' : f.overdue && !/مانده/.test(q) ? 'overdue' : 'remaining';
    return f;
  }

  function isStudentSetQuestion(q, f) {
    if (/فیش|کارمند|معلم|پرسنل|کارکنان|حقوق/.test(q) && !/دانش آموز|بدهکار/.test(q)) return false;
    const subject = /دانش آموز|بدهکار|کسانی|کسایی|نفر|ولی|اولیا|بچه|پسر|دختر|شهریه|بدهی|قسط/.test(q);
    if (!subject) return false;
    if (f.gender && f.filters.length === 1 && f.agg === 'list' && !/لیست|فهرست|اسامی|کدام|نام/.test(q)) return false; // legacy gender statistics handle this
    return f.cue || f.top > 0 || f.agg !== 'list' && /بدهی|شهریه|مانده|پرداخت|نفر/.test(q) && /میانگین|متوسط|جمع|مجموع|کل|بیشترین|کمترین/.test(q);
  }

  function studentSetAnswer(q, ctx, question) {
    const f = parseStudentQuery(q, ctx);
    if (!isStudentSetQuestion(q, f)) return null;
    const all = Array.isArray(ctx.students) ? ctx.students : [];
    if (f.phone && !all.some(x => x.hasPhone === false || x.hasPhone === true)) return 'وضعیت شمارهٔ همراه ولی در داده‌های این نسخه موجود نیست؛ برنامه را به‌روزرسانی کنید.';
    let rows = all.filter(x => f.pred.every(p => p(x)));
    const title = '**دانش‌آموزان' + (f.filters.length ? ' — ' + f.filters.join(' — ') : '') + '**';
    const sum = k => rows.reduce((a, x) => a + number(x[k]), 0);
    if (!rows.length) return `${title}\nدانش‌آموزی با این شرایط پیدا نشد.${f.amount ? '\n(مبلغ‌ها بر حسب ریال سنجیده شد' + (f.amount.toman ? '؛ تومان به ریال تبدیل شد' : '؛ اگر مقصودتان تومان است بنویسید «تومان»') + '.)' : ''}`;
    const lines = [title];
    if (f.agg === 'count') {
      lines.push(`تعداد: ${faCount(rows.length)} نفر از ${faCount(all.length)} دانش‌آموز (${percent(rows.length, all.length)})`);
      if (!f.phone) lines.push(`جمع مانده: ${money(sum('remaining'))}`);
    } else if (f.agg === 'avg') {
      lines.push(`تعداد: ${faCount(rows.length)} نفر`, `میانگین مانده: ${money(sum('remaining') / rows.length)}`, `میانگین پرداختی: ${money(sum('paid') / rows.length)}`, `میانگین مطالبه: ${money(sum('assessed') / rows.length)}`);
    } else if (f.agg === 'sum') {
      lines.push(`تعداد: ${faCount(rows.length)} نفر`, `جمع مطالبه: ${money(sum('assessed'))}`, `جمع پرداختی: ${money(sum('paid'))}`, `جمع مانده: ${money(sum('remaining'))}`, `جمع معوق: ${money(sum('overdue'))}`);
    }
    if (f.agg === 'list' || f.top > 0 || /لیست|فهرست|اسامی|کدام|چه کسانی|کیا/.test(q)) {
      const dir = f.low ? 1 : -1;
      rows = rows.slice().sort((a, b) => dir * (number(a[f.sortKey]) - number(b[f.sortKey])) || String(a.student).localeCompare(String(b.student), 'fa'));
      const limit = f.top > 0 ? Math.min(f.top, 100) : detailLimit(question, rows.length, 25);
      if (f.agg === 'list') {
        const keyLabel = { remaining: 'بدهی (مانده)', overdue: 'مبلغ معوق', paid: 'پرداختی' }[f.sortKey] || 'بدهی (مانده)';
        if (f.top > 1 && !f.phone && (f.high || f.low || f.debtor)) {
          const shown = Math.min(limit, rows.length);
          lines[0] = `**${faCount(shown)} دانش‌آموز با ${f.low ? 'کمترین' : 'بیشترین'} ${keyLabel}**`;
          lines.push(`از ${faCount(rows.length)} دانش‌آموز ${f.debtor ? 'بدهکار' : 'منطبق'}`);
        } else lines.push(`تعداد: ${faCount(rows.length)} نفر`);
        if (!f.phone) lines.push(`جمع مانده: ${money(sum('remaining'))}`, `جمع معوق: ${money(sum('overdue'))}`);
        lines.push('');
      }
      rows.slice(0, limit).forEach((x, i) => lines.push(`${i + 1}. ${x.student} (${x.class || '—'})` + (f.phone ? '' : `: مانده ${money(x.remaining)}${number(x.overdue) > 0 ? '، معوق ' + money(x.overdue) : ''}`)));
      if (rows.length > limit && !(f.top > 0)) lines.push(`${faCount(limit)} مورد از ${faCount(rows.length)} مورد نمایش داده شد؛ برای فهرست کامل بنویسید «فهرست کامل ${f.filters[0] || 'دانش‌آموزان'}».`);
    }
    if (f.amount) lines.push('(مبلغ‌ها بر حسب ریال سنجیده شد' + (f.amount.toman ? '؛ تومان به ریال تبدیل شد' : '؛ اگر مقصودتان تومان است بنویسید «تومان»') + '.)');
    return lines.join('\n');
  }

  function classCompareAnswer(q, ctx) {
    if (!/کدام کلاس|مقایسه کلاس|رتبه ?بندی کلاس|کلاس ها (?:از نظر|بر اساس)|بهترین کلاس|بدترین کلاس|وضعیت (?:هر )?کلاس ها|به تفکیک کلاس|کلاس ها را مقایسه|بدهکارترین کلاس/.test(q)) return null;
    const rows = new Map();
    (ctx.students || []).forEach(x => { const k = x.class || 'بدون کلاس'; const r = rows.get(k) || { name: k, n: 0, assessed: 0, paid: 0, remaining: 0, overdue: 0 }; r.n++; r.assessed += number(x.assessed); r.paid += number(x.paid); r.remaining += number(x.remaining); r.overdue += number(x.overdue); rows.set(k, r); });
    const list = [...rows.values()];
    if (!list.length) return 'هنوز دانش‌آموزی برای مقایسهٔ کلاس‌ها ثبت نشده است.';
    const byRate = /وصول|درصد|پرداخت|بهترین/.test(q) && !/بیشترین بدهی|بدترین|بدهکارترین/.test(q);
    const rate = r => r.assessed > 0 ? r.paid / r.assessed : 0;
    const asc = /کمترین|بدترین/.test(q) && byRate;
    list.sort((a, b) => byRate ? (asc ? rate(a) - rate(b) : rate(b) - rate(a)) : /کمترین بدهی/.test(q) ? a.remaining - b.remaining : b.remaining - a.remaining);
    const top = list[0];
    const head = byRate ? `بالاترین درصد وصول: «${top.name}» با ${percent(top.paid, top.assessed)}` : `بیشترین ماندهٔ بدهی: «${top.name}» با ${money(top.remaining)}`;
    return ['**مقایسهٔ کلاس‌ها**', head, 'توجه: معوق فقط بخش دارای سررسید گذشته است.', ...list.map((r, i) => `${i + 1}. ${r.name}: ${faCount(r.n)} نفر | مطالبه ${money(r.assessed)} | پرداختی ${money(r.paid)} (${percent(r.paid, r.assessed)}) | مانده ${money(r.remaining)} | معوق ${money(r.overdue)}`)].join('\n');
  }

  function accountsAnswer(q, ctx) {
    if (!/موجودی|مانده حساب|صندوق|بانک|حساب ها|نقدینگی|چقدر پول|تراز حساب/.test(q) || /شهریه|دانش آموز|بدهی|بدهکار/.test(q)) return null;
    const acc = Array.isArray(ctx.accounts) ? ctx.accounts : null;
    if (!acc) return 'موجودی حساب‌ها در داده‌های این نسخه موجود نیست؛ برنامه را به‌روزرسانی کنید.';
    let pick = acc;
    if (/صندوق|نقد/.test(q)) pick = acc.filter(a => a.type === 'cash' || normalize(a.name).includes('صندوق'));
    else if (/بانک|کارت/.test(q)) pick = acc.filter(a => a.type === 'bank' || normalize(a.name).includes('بانک'));
    if (!pick.length) pick = acc;
    const total = pick.reduce((a, x) => a + number(x.balance), 0);
    return ['**موجودی حساب‌ها**', ...pick.map(a => `• ${a.name}: ${money(a.balance)}`), `جمع: ${money(total)}`].join('\n');
  }

  function staffSetAnswer(q, ctx) {
    const staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    if (!staff.length) return null;
    if (/فیش|ماه|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|بهمن|اسفند/.test(q)) return null;
    const cue = /(?:جمع|مجموع|میانگین|متوسط|بیشترین|کمترین|بالاترین|پایین ترین|فهرست|لیست|چند|تعداد|کدام).*(?:حقوق|کارمند|کارکنان|معلم|پرسنل|مدیر|خدمت)|حقوق پایه|(?:معلم|معلمان|مدیر|خدمتگزار|کارمندان|کارکنان) (?:ها )?(?:کیست|کیا|کی ها)/.test(q);
    if (!cue) return null;
    const positions = [...new Set(staff.map(x => normalize(x.position)).filter(Boolean))];
    const posHit = positions.filter(p => q.split(' ').some(w => w.length >= 3 && (p.startsWith(w) || w.startsWith(p))));
    let rows = staff.filter(x => /غیر ?فعال|همه/.test(q) || x.active !== false);
    if (posHit.length) rows = rows.filter(x => posHit.includes(normalize(x.position)));
    if (!rows.length) return 'کارمندی با این شرایط ثبت نشده است.';
    const sal = rows.map(x => number(x.baseSalary)), sum = sal.reduce((a, b) => a + b, 0);
    const lines = [`**کارکنان${posHit.length ? ' — سمت ' + posHit.join('، ') : ''}**`, `تعداد: ${faCount(rows.length)} نفر`];
    if (/حقوق|میانگین|جمع|مجموع|بیشترین|کمترین|بالاترین/.test(q)) {
      lines.push(`جمع حقوق پایه: ${money(sum)}`, `میانگین حقوق پایه: ${money(sum / rows.length)}`);
      const hi = rows.slice().sort((a, b) => number(b.baseSalary) - number(a.baseSalary));
      lines.push(`بیشترین حقوق پایه: ${hi[0].name} (${money(hi[0].baseSalary)})`, `کمترین حقوق پایه: ${hi[hi.length - 1].name} (${money(hi[hi.length - 1].baseSalary)})`);
    }
    rows.slice(0, 40).forEach((x, i) => lines.push(`${i + 1}. ${x.name} — ${x.position || 'سمت ثبت نشده'}${x.active === false ? ' (غیرفعال)' : ''} — حقوق پایه ${money(x.baseSalary)}`));
    return lines.join('\n');
  }

  function healthAnswer(q, ctx) {
    const s = ctx.summary || {}, assessed = number(s.totalAssessed), collected = number(s.totalCollected), out = number(s.totalOutstanding), od = number(s.totalOverdue), exp = number(s.totalExpenses);
    const acc = Array.isArray(ctx.accounts) ? ctx.accounts.reduce((a, x) => a + number(x.balance), 0) : null;
    const net = collected - exp, rate = assessed > 0 ? collected / assessed : 0, odShare = out > 0 ? od / out : 0, ratio = collected > 0 ? exp / collected : 0;
    const lines = ['**ارزیابی وضعیت مالی بر پایهٔ داده‌های ثبت‌شده**',
      `درصد وصول: ${percent(collected, assessed)} | معوق به کل مانده: ${percent(od, out)} | نسبت هزینه به دریافتی: ${collected > 0 ? percent(exp, collected) : 'قابل محاسبه نیست'}`,
      `دریافتی ${money(collected)} − هزینه ${money(exp)} = ${net >= 0 ? 'مازاد' : 'کسری'} ${money(Math.abs(net))}`];
    if (acc != null) lines.push(`موجودی حساب‌ها: ${money(acc)}`);
    lines.push('**نکات:**');
    const notes = [];
    if (assessed > 0 && rate < 0.5) notes.push('کمتر از نیمی از مطالبات وصول شده است؛ پیگیری اقساط در اولویت باشد.');
    else if (assessed > 0) notes.push('وصول مطالبات در سطح قابل قبول است.');
    if (out > 0 && odShare > 0.25) notes.push(`${percent(od, out)} از ماندهٔ مطالبات سررسید گذشته است؛ از «اقساط نزدیک سررسید» و «تحلیل معوقات» کمک بگیرید.`);
    if (net < 0) notes.push('هزینه‌ها از دریافتی‌های ثبت‌شده بیشتر است.');
    else if (collected > 0 && ratio > 0.8) notes.push('هزینه‌ها بیش از ۸۰٪ دریافتی‌هاست؛ حاشیهٔ مالی کم است.');
    if (Array.isArray(ctx.pending) && ctx.pending.length) notes.push(`${faCount(ctx.pending.length)} سند در کارتابل منتظر تأیید پرداخت است.`);
    if (!notes.length) notes.push('نکتهٔ هشداردهنده‌ای در داده‌های فعلی دیده نشد.');
    notes.forEach(n => lines.push('• ' + n));
    lines.push('این ارزیابی فقط بر داده‌های واردشده در برنامه تکیه دارد.');
    return lines.join('\n');
  }

  function receivablesAnswer(ctx) {
    const s = ctx.summary || {}, students = ctx.students || [];
    const debtors = students.filter(x => number(x.remaining) > 0), late = students.filter(x => number(x.overdue) > 0);
    return ['**مطالبات وصول‌نشده**', `کل مانده: ${money(s.totalOutstanding)} (${percent(number(s.totalOutstanding), number(s.totalAssessed))} از کل مطالبات)`, `از این مبلغ سررسید گذشته (معوق): ${money(s.totalOverdue)}`, `دانش‌آموزان بدهکار: ${faCount(debtors.length)} نفر از ${faCount(students.length)} | دارای معوق: ${faCount(late.length)} نفر`, 'برای جزئیات بنویسید «۵ بدهکار اول»، «تحلیل معوقات» یا «کدام کلاس بیشترین بدهی را دارد؟».'].join('\n');
  }

  function todoAnswer(ctx) {
    const lines = ['**اولویت‌های پیشنهادی امروز**'];
    const today = jSerial(ctx.today), rows = today != null ? installmentRows(ctx) : [];
    const late = rows.filter(r => r.serial < today), soon = rows.filter(r => r.serial >= today && r.serial <= today + 7);
    let n = 0;
    if (late.length) lines.push(`${++n}. ${faCount(new Set(late.map(r => r.student)).size)} دانش‌آموز قسط معوق دارند (جمع ${money(late.reduce((a, r) => a + r.remaining, 0))}) — از «پیام به اولیا» یادآوری بفرستید.`);
    if (soon.length) lines.push(`${++n}. ${faCount(soon.length)} قسط تا ۷ روز آینده سررسید می‌شود (جمع ${money(soon.reduce((a, r) => a + r.remaining, 0))}).`);
    if (Array.isArray(ctx.pending) && ctx.pending.length) lines.push(`${++n}. ${faCount(ctx.pending.length)} سند هزینه در کارتابل منتظر تأیید پرداخت است.`);
    const noPhone = (ctx.students || []).filter(x => x.hasPhone === false).length;
    if (noPhone) lines.push(`${++n}. برای ${faCount(noPhone)} دانش‌آموز شمارهٔ ولی ثبت نشده و پیام‌رسانی ممکن نیست.`);
    const top = (ctx.students || []).slice().sort((a, b) => number(b.overdue) - number(a.overdue)).filter(x => number(x.overdue) > 0).slice(0, 3);
    if (top.length) lines.push(`${++n}. بیشترین معوق: ` + top.map(x => `${x.student} (${money(x.overdue)})`).join('، '));
    if (!n) lines.push('مورد فوری ثبت نشده است؛ اقساط معوق، سررسید هفتهٔ آینده و کارتابل خالی است.');
    return lines.join('\n');
  }

  // Short direct answer for a single student (father, number, class, next installment, debt) before the profile.
  function studentFocus(student, q) {
    const ins = [];
    (student.dues || []).forEach(d => (d.installments || []).forEach(i => { if (number(i.remaining) > 0 && i.due) ins.push({ ...i, category: d.category }); }));
    ins.sort((a, b) => String(a.due).localeCompare(String(b.due)));
    if (/قسط بعدی|سررسید بعدی|تاریخ قسط|قسط بعد|کی باید بپردازد|کی سررسید/.test(q)) {
      const next = ins.find(i => jSerial(i.due) >= jSerial((student.__today || '')) ) || ins[0];
      return next ? `**پاسخ کوتاه:** قسط بعدی ${student.student}: ${next.label || next.category} به مبلغ ${money(next.remaining)} با سررسید ${next.due}.` : `**پاسخ کوتاه:** برای ${student.student} قسط پرداخت‌نشده‌ای ثبت نشده است.`;
    }
    if (/پدر/.test(q) && student.father) return `**پاسخ کوتاه:** نام پدر ${student.student}: ${student.father}.`;
    if (/شماره دانش|شناسه دانش/.test(q) && student.studentNo) return `**پاسخ کوتاه:** شمارهٔ دانش‌آموزی ${student.student}: ${student.studentNo}.`;
    if (/(?:چه|کدام) کلاس|کلاس .* چیست|پایه/.test(q) && student.class) return `**پاسخ کوتاه:** ${student.student} در «${student.class}» است.`;
    if (/چقدر بدهکار|بدهی|مانده/.test(q)) return `**پاسخ کوتاه:** مانده بدهی ${student.student}: ${money(student.remaining)}${number(student.overdue) > 0 ? ' (که ' + money(student.overdue) + ' معوق است)' : ''}.`;
    return '';
  }

  function exactPerson(q, records, key) {
    return (records || []).filter(r => { const toks = normalize(r && r[key]).split(' ').filter(Boolean); return toks.length >= 2 && toks.every(t => q.split(' ').includes(t)); });
  }

  function bestMatches(q, context) {
    const docs = [];
    (context.students || []).forEach(x => docs.push({ kind: 'student', item: x, text: normalize([x.student,x.class,...(x.dues||[]).map(d=>d.category)].join(' ')) }));
    (context.staff || []).forEach(x => docs.push({ kind: 'staff', item: x, text: normalize([x.name,x.position].join(' ')) }));
    (context.expenses || []).forEach(x => docs.push({ kind: 'expense', item: x, text: normalize([x.category,x.employee,x.date].join(' ')) }));
    (context.payments || []).forEach(x => docs.push({ kind: 'payment', item: x, text: normalize([x.category,x.student,x.class,x.method,x.date].join(' ')) }));
    const terms = q.split(' ').filter(x => x.length >= 3 && !STOP.has(x));
    if (!terms.length) return [];
    return docs.map(d => ({ ...d, score: terms.reduce((n,t) => n + (d.text.includes(t) ? (d.text.includes(q) ? 3 : 1) : 0), 0) })).filter(d => d.score > 0).sort((a,b) => b.score-a.score).slice(0,5);
  }

  function guide() {
    if (root && root.SetiaGuide) return root.SetiaGuide;
    try { if (typeof require === 'function') return require('./setia-guide.js'); } catch (e) { /* guide engine optional */ }
    return null;
  }

  // ===== 2.1.0 — Information engine extension: reads the stored data, filters, calculates. Nothing is invented. =====
  const ORD_WORDS = { اول: 1, یکم: 1, دوم: 2, سوم: 3, چهارم: 4, پنجم: 5, ششم: 6, هفتم: 7, هشتم: 8, نهم: 9, دهم: 10, یازدهم: 11, دوازدهم: 12 };
  const GENERIC_ACCOUNT = new Set(['بانک', 'حساب', 'موجودی', 'مانده', 'وضعیت', 'صندوق', 'چقدر', 'است', 'مدرسه', 'کارت', 'نقد', 'کل']);

  function faNum(n) { return String(n).replace(/\d/g, d => DIGITS[Number(d)]); }
  function dateParts(s) { const m = toAscii(s || '').match(/(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; }
  function jToday(ctx) { return dateParts(ctx && ctx.today) || null; }
  function words(q) { return String(q || '').split(' ').filter(Boolean); }
  function hasWord(q, w) { return (' ' + q + ' ').includes(' ' + w + ' '); }

  // Month names in a question: «آبان»، «آبان ماه»، «آبانماه»؛ returns month numbers in order of appearance.
  function monthsIn(q) {
    const out = [];
    words(q).forEach(tok => {
      const t = tok.replace(/ماه$/, '').replace(/^(?:در|از|تا|برای)(?=[آ-ی]{3,})/, m => m);
      const names = MONTHS.map(normalize);
      let i = names.indexOf(t);
      if (i < 0) { const t2 = t.replace(/^(?:در|از|تا|برای|ماه)/, ''); i = names.indexOf(t2); }
      if (i >= 0 && !out.includes(i + 1)) out.push(i + 1);
    });
    return out;
  }

  function periodsOf(q, ctx, rows) {
    const t = jToday(ctx) || { y: 0, m: 0, d: 0 };
    const yearM = q.match(/(?:^|\D)((?:13|14)\d{2})(?:\D|$)/);
    let y = yearM ? +yearM[1] : null;
    let ms = monthsIn(q);
    if (/ماه جاری|این ماه|همین ماه|ماه حاضر|ماه فعلی/.test(q)) { ms = [t.m]; y = y || t.y; }
    else if (/ماه (?:گذشته|قبل|پیش)/.test(q)) { let m = t.m - 1, yy = y || t.y; if (m < 1) { m = 12; yy -= 1; } ms = [m]; y = yy; }
    if (!ms.length && y == null) return [];
    if (!ms.length) return [{ y, m: null, label: 'سال ' + faNum(y) }];
    return ms.map(m => {
      let yy = y;
      if (yy == null) {
        const years = [...new Set((rows || []).map(r => dateParts(r.date)).filter(p => p && p.m === m).map(p => p.y))].sort((a, b) => b - a);
        yy = years.find(v => v <= t.y) || years[0] || t.y;
      }
      return { y: yy, m, label: monthName(yy + '/' + m) };
    });
  }
  function inPeriod(date, p) { const d = dateParts(date); return !!d && (p.y == null || d.y === p.y) && (p.m == null || d.m === p.m); }

  function ordsIn(q) { return Object.keys(ORD_WORDS).filter(w => hasWord(q, w)).map(w => ({ w, n: ORD_WORDS[w] })); }

  // Which registered classes does the question mean? «کلاس اول» → every class of grade 1; «اول - الف» → that class.
  function resolveClasses(q, ctx) {
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    if (!classes.length) return [];
    const exact = classes.filter(c => q.includes(normalize(c.name)));
    if (exact.length) return exact;
    const part = c => normalize(String(c.name || '').split(' - ').slice(-1)[0]);
    const gradeOf = c => normalize(c.grade || String(c.name || '').split(' - ')[0]);
    const ords = ordsIn(q);
    const mentionsClass = /کلاس|پایه|دانش آموزان|دانش آموز/.test(q);
    let pool = [];
    if (ords.length && mentionsClass) pool = classes.filter(c => ords.some(o => hasWord(gradeOf(c), o.w)));
    const byGradeName = classes.filter(c => { const g = gradeOf(c); return g && g.length >= 3 && q.includes(g); });
    if (!pool.length && byGradeName.length) pool = byGradeName;
    if (pool.length) {
      const toks = words(q);
      const refined = pool.filter(c => { const p = part(c); return p && !ORD_WORDS[p] && toks.includes(p); });
      return refined.length ? refined : pool;
    }
    if (mentionsClass) {
      const toks = words(q).filter(t => t.length <= 6);
      const byPart = classes.filter(c => { const p = part(c); return p && toks.includes(p) && /کلاس/.test(q); });
      if (byPart.length && byPart.length < classes.length) return byPart;
    }
    return [];
  }

  function dueSum(student, headRe) {
    const dues = (student.dues || []).filter(d => !headRe || headRe.test(normalize(d.category)));
    return dues.reduce((a, d) => ({ assessed: a.assessed + number(d.assessed), paid: a.paid + number(d.paid), remaining: a.remaining + number(d.remaining) }), { assessed: 0, paid: 0, remaining: 0 });
  }
  function overdueOf(student, headRe) {
    return (student.dues || []).filter(d => !headRe || headRe.test(normalize(d.category)))
      .reduce((a, d) => a + (d.installments || []).reduce((b, i) => b + (number(i.remaining) > 0 && i.due && jSerial(i.due) < jSerial(student.__today || '') ? number(i.remaining) : 0), 0), 0);
  }

  function allHeads(ctx) {
    const set = new Set();
    Object.keys(ctx.incomeByCategory || {}).forEach(k => set.add(k));
    Object.keys(ctx.expensesByCategory || {}).forEach(k => set.add(k));
    (ctx.payments || []).forEach(p => p.category && set.add(p.category));
    (ctx.expenses || []).forEach(e => e.category && set.add(e.category));
    (ctx.students || []).forEach(s => (s.dues || []).forEach(d => d.category && set.add(d.category)));
    return [...set].filter(h => normalize(h).length >= 2);
  }
  function headIn(q, ctx) {
    const heads = allHeads(ctx).map(h => ({ h, n: normalize(h) })).sort((a, b) => b.n.length - a.n.length);
    return heads.find(x => (' ' + q + ' ').includes(' ' + x.n + ' ') || (x.n.length >= 4 && q.includes(x.n)));
  }

  function incomeRows(ctx) { return (ctx.payments || []).map(p => ({ date: p.date, category: p.category || 'سایر', amount: p.refund ? -number(p.amount) : number(p.amount), student: p.student, class: p.class, method: p.method })); }
  function expenseRows(ctx) { return (ctx.expenses || []).map(e => ({ date: e.date, category: e.category || 'سایر', amount: number(e.amount), employee: e.employee, note: e.note })); }

  function sumBy(rows, key) {
    const m = new Map();
    rows.forEach(r => m.set(r[key], (m.get(r[key]) || 0) + number(r.amount)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }

  // ---- employees ----
  function findStaff(q, ctx) {
    const staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    let r = exactPerson(q, staff, 'name');
    if (!r.length) r = personMatches(q, staff, 'name');
    return r;
  }
  function genderFa(g) { const n = normalize(g); return n === 'زن' ? 'زن' : n === 'مرد' ? 'مرد' : (g || ''); }
  function employeeProfileAnswer(e, ctx, q) {
    // A single identity/contact field asked on its own gets a one-line answer (managers only).
    const fields = [['تلفن|شماره تماس|موبایل|همراه', 'تلفن', e.phone], ['کد ملی|شماره ملی', 'کد ملی', e.nationalId], ['آدرس|نشانی', 'نشانی', e.address], ['شماره بیمه', 'شمارهٔ بیمه', e.insuranceNo], ['شبا', 'شبا', e.sheba], ['شناسنامه', 'شمارهٔ شناسنامه', e.idNo]];
    const only = fields.filter(f => new RegExp(f[0]).test(q));
    if (only.length && !/اطلاعات|مشخصات|پرونده|همه/.test(q)) {
      if (ctx.access && ctx.access !== 'admin') return 'این اطلاعات هویتی و تماس فقط برای مدیر قابل نمایش است.';
      return only.map(f => f[2] ? `${f[1]} ${e.name}: ${f[2]}` : `${f[1]} برای ${e.name} ثبت نشده است.`).join('\n');
    }
    const L = [`**اطلاعات ثبت‌شدهٔ ${e.name}**`, '', '**اطلاعات شغلی**',
      `سمت: ${e.position || 'ثبت نشده'} | وضعیت: ${e.active === false || e.active === 0 ? 'غیرفعال' : 'فعال'}`,
      `تاریخ شروع به کار: ${e.workingSince || 'ثبت نشده'}`,
      `حقوق پایه: ${money(e.baseSalary)}${number(e.responsibility) > 0 ? ' | حق مسئولیت: ' + money(e.responsibility) : ''}${number(e.allowances) > 0 ? ' | مزایای ثابت: ' + money(e.allowances) : ''}`,
      `بیمهٔ تأمین اجتماعی: ${e.insured === false ? 'غیرمشمول' : 'مشمول'}`,
      '', '**اطلاعات شخصی**'];
    if (e.gender) L.push(`جنسیت: ${genderFa(e.gender)}`);
    if (e.father) L.push(`نام پدر: ${e.father}`);
    if (e.birthDate) L.push(`تاریخ تولد: ${e.birthDate}`);
    if (e.marital) L.push(`وضعیت تأهل: ${e.marital}${number(e.kids) ? ' | تعداد فرزندان: ' + faCount(e.kids) : ''}`);
    const asked = /تلفن|شماره تماس|موبایل|همراه|آدرس|نشانی|کد ملی|شماره ملی|شماره بیمه|شبا|حساب بانکی|شناسنامه/.test(q) || /اطلاعات شخصی|مشخصات|پرونده|همه اطلاعات|اطلاعات کامل/.test(q);
    if (asked) {
      if (ctx.access && ctx.access !== 'admin') L.push('اطلاعات هویتی و تماس (کد ملی، تلفن، نشانی، شماره بیمه و شبا) فقط برای مدیر قابل نمایش است.');
      else {
        const sens = [['کد ملی', e.nationalId], ['شمارهٔ شناسنامه', e.idNo], ['تلفن', e.phone], ['نشانی', e.address], ['شمارهٔ بیمه', e.insuranceNo], ['شبا', e.sheba]].filter(x => x[1]);
        if (sens.length) L.push(...sens.map(x => `${x[0]}: ${x[1]}`));
        else if (/تلفن|آدرس|نشانی|کد ملی|بیمه|شبا/.test(q)) L.push('این اطلاعات برای این کارمند ثبت نشده است (یا در این نسخه در دسترس نیست).');
      }
    }
    const slips = payrollRows(ctx).filter(r => normalize(r.employee) === normalize(e.name));
    if (slips.length) {
      const last = slips.slice().sort((a, b) => number(a.year) * 13 + number(a.month) - (number(b.year) * 13 + number(b.month))).pop();
      L.push('', `تعداد فیش‌های ثبت‌شده: ${faCount(slips.length)} | آخرین فیش: ${monthName(last.year + '/' + last.month)} (خالص ${money(last.net)})`);
    } else L.push('', 'فیش حقوقی ثبت‌شده‌ای برای این کارمند نیست.');
    return L.join('\n');
  }

  function slipText(r) {
    const L = [`**فیش حقوقی ${r.employee} — ${monthName(r.year + '/' + r.month)}**`];
    if (number(r.workingDays)) L.push(`روزهای کارکرد: ${faCount(r.workingDays)}${number(r.monthDays) ? ' از ' + faCount(r.monthDays) : ''}`);
    L.push('**مزایا و حقوق**', `• حقوق پایه: ${money(r.base)}`);
    if (number(r.responsibility)) L.push(`• حق مسئولیت: ${money(r.responsibility)}`);
    if (number(r.overtime)) L.push(`• اضافه‌کاری/حق‌التدریس: ${money(r.overtime)}`);
    (r.allowances || []).filter(a => number(a.amount)).forEach(a => L.push(`• ${a.title}: ${money(a.amount)}`));
    L.push(`جمع ناخالص: ${money(r.gross)}`);
    const ded = (r.deductions || []).filter(a => number(a.amount));
    if (ded.length) { L.push('**کسورات**'); ded.forEach(a => L.push(`• ${a.title}: ${money(a.amount)}`)); }
    L.push(`جمع کسورات: ${money(number(r.totalDeductions) || ded.reduce((a, x) => a + number(x.amount), 0))}`, `**خالص قابل پرداخت: ${money(r.net)}**`);
    const extra = [];
    if (number(r.insuredBase)) extra.push(`حقوق مشمول بیمه ${money(r.insuredBase)}`);
    if (number(r.employerInsurance)) extra.push(`سهم بیمهٔ کارفرما ${money(r.employerInsurance)}`);
    if (number(r.unemploymentInsurance)) extra.push(`بیمهٔ بیکاری ${money(r.unemploymentInsurance)}`);
    if (extra.length) L.push('اطلاعات تکمیلی: ' + extra.join(' | '));
    L.push(`وضعیت: ${r.status === 'paid' ? 'پرداخت‌شده' : 'منتظر تأیید پرداخت'}${r.account ? ' | حساب: ' + r.account : ''}${r.date ? ' | تاریخ ثبت: ' + r.date : ''}`);
    return L.join('\n');
  }

  function payslipAnswer(q, ctx) {
    const rows = payrollRows(ctx);
    const staff = findStaff(q, ctx);
    if (!staff.length) return null;
    const names = new Set(staff.map(s => normalize(s.name)));
    if (staff.length > 1 && !/همه|هر/.test(q)) return 'نام واردشده با چند کارمند تطبیق دارد: ' + staff.slice(0, 6).map(x => `${x.name} (${x.position || 'سمت ثبت نشده'})`).join('، ') + '. لطفاً نام کامل را بنویسید.';
    const mine = rows.filter(r => names.has(normalize(r.employee)));
    const who = staff[0].name;
    if (!mine.length) return `برای ${who} هیچ فیش حقوقی ثبت نشده است.`;
    const ms = monthsIn(q), y = (q.match(/(?:^|\D)((?:13|14)\d{2})(?:\D|$)/) || [])[1];
    let pick = mine;
    if (ms.length) pick = pick.filter(r => ms.includes(number(r.month)));
    if (y) pick = pick.filter(r => String(r.year) === y);
    if (/ماه (?:گذشته|قبل)/.test(q) || /ماه جاری|این ماه/.test(q)) { const t = jToday(ctx); if (t) { let m = t.m, yy = t.y; if (/ماه (?:گذشته|قبل)/.test(q)) { m -= 1; if (m < 1) { m = 12; yy -= 1; } } pick = mine.filter(r => number(r.month) === m && number(r.year) === yy); } }
    if ((ms.length || y) && !pick.length) {
      const avail = mine.slice().sort((a, b) => number(b.year) * 13 + number(b.month) - (number(a.year) * 13 + number(a.month))).map(r => monthName(r.year + '/' + r.month));
      return `برای ${who} در این ماه فیش حقوقی ثبت نشده است. ماه‌های دارای فیش: ${avail.join('، ')}.`;
    }
    if (!ms.length && !y && !/ماه (?:گذشته|قبل)|ماه جاری|این ماه/.test(q)) {
      const sorted = mine.slice().sort((a, b) => number(b.year) * 13 + number(b.month) - (number(a.year) * 13 + number(a.month)));
      if (/همه|فهرست|لیست|تاریخچه|سوابق/.test(q) || sorted.length > 1 && !/آخرین|اخرین|جدیدترین/.test(q)) {
        return [`**فیش‌های حقوقی ${who}** (${faCount(sorted.length)} فیش)`, ...sorted.slice(0, 24).map(r => `• ${monthName(r.year + '/' + r.month)}: ناخالص ${money(r.gross)}؛ کسورات ${money(r.totalDeductions)}؛ خالص ${money(r.net)} — ${r.status === 'paid' ? 'پرداخت‌شده' : 'منتظر پرداخت'}`), 'برای دیدن جزئیات یک فیش، نام ماه را هم بنویسید (مثلاً «فیش آذر ' + who + '»).'].join('\n');
      }
      pick = sorted.slice(0, 1);
    }
    return pick.slice(0, 3).map(slipText).join('\n\n---\n\n');
  }

  // ---- classes & students ----
  function classLabelList(cs) { return cs.map(c => c.name).join('، '); }
  function studentsOf(ctx, classes) { const names = new Set(classes.map(c => c.name)); return (ctx.students || []).filter(s => names.has(s.class)); }

  function classListAnswer(q, ctx, classes) {
    const L = [];
    const total = studentsOf(ctx, classes).length;
    L.push(`**دانش‌آموزان ${classes.length === 1 ? classes[0].name : 'کلاس‌های منطبق'}** (${faCount(total)} نفر)`);
    const lim = detailLimit(q, total, 120);
    let printed = 0;
    classes.forEach(c => {
      const st = (ctx.students || []).filter(s => s.class === c.name);
      L.push(`**${c.name}** — تعداد: ${faCount(st.length)} نفر`);
      st.forEach((s, i) => { if (printed < lim) { L.push(`${i + 1}. ${s.student}`); printed++; } });
    });
    if (total > printed) L.push(`${faCount(printed)} مورد از ${faCount(total)} مورد نمایش داده شد؛ برای فهرست بیشتر بنویسید «فهرست کامل».`);
    if (!total) L.push('در این کلاس دانش‌آموزی ثبت نشده است.');
    return L.join('\n');
  }

  function classCountAnswer(ctx) {
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    if (!classes.length) return 'کلاسی در برنامه ثبت نشده است.';
    const byGrade = new Map();
    classes.forEach(c => { const k = c.grade || 'بدون پایه'; const o = byGrade.get(k) || { n: 0, st: 0, names: [] }; o.n++; o.st += number(c.studentCount); o.names.push(c.name); byGrade.set(k, o); });
    return [`**تعداد کل کلاس‌ها: ${faCount(classes.length)}** در ${faCount(byGrade.size)} پایه`, ...[...byGrade.entries()].map(([g, o]) => `• ${g}: ${faCount(o.n)} کلاس (${o.names.join('، ')})، ${faCount(o.st)} دانش‌آموز`), `مجموع دانش‌آموزان ثبت‌شده: ${faCount((ctx.students || []).length)} نفر`].join('\n');
  }

  function deletedStudentsAnswer(q, ctx) {
    const rows = Array.isArray(ctx.deletedStudents) ? ctx.deletedStudents : null;
    if (!rows) return 'فهرست دانش‌آموزان حذف‌شده در داده‌های این نسخه موجود نیست؛ برنامه را به‌روزرسانی کنید.';
    if (!rows.length) return 'تاکنون دانش‌آموزی حذف نشده است.';
    const lim = detailLimit(q, rows.length, 60);
    return [`**دانش‌آموزان حذف‌شده (${faCount(rows.length)} نفر)**`, ...rows.slice(0, lim).map((x, i) => `${i + 1}. ${x.student} — ${x.class || 'کلاس ثبت نشده'} — تاریخ حذف ${x.deletedAt || '—'} — مطالبه ${money(x.assessed)}، پرداخت‌شده ${money(x.paid)}`), rows.length > lim ? `${faCount(lim)} مورد از ${faCount(rows.length)} مورد نمایش داده شد.` : '', 'جزئیات کامل: «گزارشات ← تراکنش‌های حذف‌شده».'].filter(Boolean).join('\n');
  }
  function deletedTransactionsAnswer(q, ctx) {
    const rows = Array.isArray(ctx.deletedTransactions) ? ctx.deletedTransactions : null;
    if (!rows) return null;
    if (!rows.length) return 'تاکنون بدهی یا تراکنشی حذف نشده است.';
    const lim = detailLimit(q, rows.length, 40);
    return [`**بدهی‌ها/تراکنش‌های حذف‌شده (${faCount(rows.length)} مورد)**`, ...rows.slice(-lim).reverse().map(x => `• ${x.date} — ${x.student} (${x.class || '—'}) — ${x.category}: ${money(x.amount)}، پرداخت‌شده ${money(x.paid)}`)].join('\n');
  }

  function classTuitionAnswer(q, ctx, classes) {
    const headHit = headIn(q, ctx);
    const wantsTuition = /شهریه/.test(q);
    const headRe = headHit && !/^شهریه$/.test(headHit.n) ? new RegExp(headHit.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) : (wantsTuition ? /شهریه/ : null);
    const today = ctx.today || '';
    const stats = classes.map(c => {
      const st = (ctx.students || []).filter(s => s.class === c.name).map(s => Object.assign({}, s, { __today: today }));
      const t = st.reduce((a, s) => { const d = dueSum(s, headRe); return { assessed: a.assessed + d.assessed, paid: a.paid + d.paid, remaining: a.remaining + d.remaining, overdue: a.overdue + overdueOf(s, headRe), debtors: a.debtors + (d.remaining > 0 ? 1 : 0) }; }, { assessed: 0, paid: 0, remaining: 0, overdue: 0, debtors: 0 });
      return { c, n: st.length, ...t };
    });
    const label = headRe ? (headHit && !/^شهریه$/.test(headHit.n) ? headHit.h : 'شهریه') : 'کل مطالبات';
    const lines = [`**${label} — ${classes.length === 1 ? classes[0].name : 'کلاس‌های منطبق'}**`];
    stats.forEach(x => lines.push(`${classes.length > 1 ? '• ' + x.c.name + ': ' : ''}${faCount(x.n)} دانش‌آموز | مطالبه ${money(x.assessed)} | دریافتی ${money(x.paid)} | مانده ${money(x.remaining)} | معوق ${money(x.overdue)} | بدهکار ${faCount(x.debtors)} نفر | وصول ${percent(x.paid, x.assessed)}`));
    if (stats.length > 1) {
      const T = stats.reduce((a, x) => ({ n: a.n + x.n, assessed: a.assessed + x.assessed, paid: a.paid + x.paid, remaining: a.remaining + x.remaining, overdue: a.overdue + x.overdue, debtors: a.debtors + x.debtors }), { n: 0, assessed: 0, paid: 0, remaining: 0, overdue: 0, debtors: 0 });
      lines.push(`**جمع:** ${faCount(T.n)} دانش‌آموز | مطالبه ${money(T.assessed)} | دریافتی ${money(T.paid)} | مانده ${money(T.remaining)} | معوق ${money(T.overdue)} | وصول ${percent(T.paid, T.assessed)}`);
    }
    const sets = studentsOf(ctx, classes).map(s => Object.assign({}, s, { __rem: dueSum(s, headRe).remaining })).filter(s => s.__rem > 0).sort((a, b) => b.__rem - a.__rem);
    if (sets.length && /بدهکار|بدهی|مانده|معوق|فهرست|لیست/.test(q)) lines.push('**بیشترین مانده‌ها**', ...sets.slice(0, detailLimit(q, sets.length, 10)).map((s, i) => `${i + 1}. ${s.student}: ${money(s.__rem)}`));
    if (headRe && !stats.some(x => x.assessed > 0)) lines.push('برای این سرفصل در این کلاس مطالبه‌ای ثبت نشده است.');
    return lines.join('\n');
  }

  // ---- money by period / head / account ----
  function expenseTotalAnswer(q, ctx) {
    const rows = expenseRows(ctx);
    const per = periodsOf(q, ctx, rows);
    const head = headIn(q, ctx);
    const out = [];
    const calc = p => {
      let r = rows.filter(x => !p || inPeriod(x.date, p));
      if (head && ctx.expensesByCategory && ctx.expensesByCategory[head.h] != null) r = r.filter(x => normalize(x.category) === head.n);
      return r;
    };
    const targets = per.length ? per : [null];
    let grand = 0, any = false;
    targets.forEach(p => {
      const r = calc(p), tot = r.reduce((a, x) => a + x.amount, 0);
      grand += tot; if (r.length) any = true;
      out.push(`**هزینه‌های ${p ? p.label : 'کل دوره'}${head && ctx.expensesByCategory && ctx.expensesByCategory[head.h] != null ? ' — سرفصل ' + head.h : ''}:** ${money(tot)} (${faCount(r.length)} مورد)`);
      const by = sumBy(r, 'category');
      if (by.length > 1 || (by.length === 1 && !head)) by.slice(0, 12).forEach(([k, v]) => out.push(`  • ${k}: ${money(v)} (${percent(v, tot)})`));
      if (/فهرست|لیست|جزئیات|ریز|تک ?تک/.test(q) && r.length) r.slice(0, detailLimit(q, r.length, 25)).forEach(x => out.push(`  – ${x.date || 'بدون تاریخ'} | ${x.category}${x.employee ? ' | ' + x.employee : ''}: ${money(x.amount)}`));
      if (!r.length) out.push('  در این بازه هزینه‌ای ثبت نشده است.');
    });
    if (targets.length > 1) out.push(`**جمع کل بازه‌ها: ${money(grand)}**`);
    out.push('هزینه‌های تأییدشدهٔ پرداخت و فیش‌های حقوقی نهایی‌شده (هزینهٔ کارفرما) محاسبه شده‌اند؛ اسناد منتظر تأیید در کارتابل شامل نیستند.');
    return out.join('\n');
  }

  function incomeTotalAnswer(q, ctx) {
    const rows = incomeRows(ctx), per = periodsOf(q, ctx, rows), head = headIn(q, ctx);
    const targets = per.length ? per : [null];
    const out = []; let grand = 0;
    targets.forEach(p => {
      let r = rows.filter(x => !p || inPeriod(x.date, p));
      if (head && (ctx.incomeByCategory || {})[head.h] != null) r = r.filter(x => normalize(x.category) === head.n);
      const tot = r.reduce((a, x) => a + x.amount, 0); grand += tot;
      out.push(`**دریافتی‌های ${p ? p.label : 'کل دوره'}${head && (ctx.incomeByCategory || {})[head.h] != null ? ' — سرفصل ' + head.h : ''}:** ${money(tot)} (${faCount(r.length)} تراکنش، عودت‌ها کسر شده)`);
      const by = sumBy(r, 'category'); if (by.length > 1) by.slice(0, 10).forEach(([k, v]) => out.push(`  • ${k}: ${money(v)}`));
      const byM = sumBy(r.map(x => ({ method: x.method || 'ثبت نشده', amount: x.amount })), 'method'); if (byM.length > 1) out.push('  روش پرداخت: ' + byM.map(([k, v]) => `${k} ${money(v)}`).join('، '));
      if (!r.length) out.push('  در این بازه دریافتی ثبت نشده است.');
    });
    if (targets.length > 1) out.push(`**جمع کل بازه‌ها: ${money(grand)}**`);
    return out.join('\n');
  }

  function periodNetAnswer(q, ctx) {
    const inc = incomeRows(ctx), exp = expenseRows(ctx);
    const per = periodsOf(q, ctx, inc.concat(exp));
    const out = [];
    (per.length ? per : [null]).forEach(p => {
      const i = inc.filter(x => !p || inPeriod(x.date, p)).reduce((a, x) => a + x.amount, 0);
      const e = exp.filter(x => !p || inPeriod(x.date, p)).reduce((a, x) => a + x.amount, 0);
      out.push(`**${p ? p.label : 'کل دوره'}**`, `دریافتی‌ها: ${money(i)} | هزینه‌ها: ${money(e)}`, `دریافتی منهای هزینه: ${money(i - e)} (${i - e >= 0 ? 'مثبت' : 'منفی'}؛ سود یا جریان نقد بانکی نیست)`);
    });
    return out.join('\n');
  }

  function headReportAnswer(q, ctx) {
    const head = headIn(q, ctx);
    if (!head) return null;
    const inc = incomeRows(ctx).filter(x => normalize(x.category) === head.n);
    const exp = expenseRows(ctx).filter(x => normalize(x.category) === head.n);
    const per = periodsOf(q, ctx, inc.concat(exp));
    const targets = per.length ? per : [null];
    const out = [], selectedIncome = [], selectedExpenses = [];
    targets.forEach(p => {
      const I = inc.filter(x => !p || inPeriod(x.date, p)), E = exp.filter(x => !p || inPeriod(x.date, p));
      selectedIncome.push(...I); selectedExpenses.push(...E);
      const label = p ? p.label : 'کل دوره';
      out.push(`**گزارش سرفصل «${head.h}» — ${label}**`);
      const iT = I.reduce((a, x) => a + x.amount, 0), eT = E.reduce((a, x) => a + x.amount, 0);
      if (I.length || !E.length) out.push(`دریافتی‌ها: ${money(iT)} در ${faCount(I.length)} تراکنش`);
      if (E.length || !I.length) out.push(`هزینه‌ها: ${money(eT)} در ${faCount(E.length)} مورد`);
      if (!I.length && !E.length) out.push('در این بازه تراکنشی برای این سرفصل ثبت نشده است.');
    });
    const dues = (ctx.students || []).reduce((a, s) => { const d = dueSum(s, new RegExp(head.n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))); return { assessed: a.assessed + d.assessed, paid: a.paid + d.paid, remaining: a.remaining + d.remaining }; }, { assessed: 0, paid: 0, remaining: 0 });
    if (dues.assessed > 0) out.push(`وضعیت مطالبات این سرفصل (کل دوره): مطالبه ${money(dues.assessed)} | دریافتی ${money(dues.paid)} | مانده ${money(dues.remaining)} | وصول ${percent(dues.paid, dues.assessed)}`);
    const byM = new Map(); selectedIncome.concat(selectedExpenses).forEach(x => { const d = dateParts(x.date); if (d) { const k = d.y + '/' + d.m; byM.set(k, (byM.get(k) || 0) + x.amount); } });
    if (!per.length && byM.size > 1) out.push('**به تفکیک ماه**', ...[...byM.entries()].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })).map(([k, v]) => `• ${monthName(k)}: ${money(v)}`));
    const last = selectedIncome.concat(selectedExpenses).filter(x => x.date).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, detailLimit(q, selectedIncome.length + selectedExpenses.length, 5));
    if (last.length) out.push('**آخرین ثبت‌ها**', ...last.map(x => `• ${x.date}: ${money(x.amount)}${x.student ? ' — ' + x.student : ''}${x.employee ? ' — ' + x.employee : ''}`));
    return out.join('\n');
  }

  function accountDetailAnswer(q, ctx) {
    const acc = Array.isArray(ctx.accounts) ? ctx.accounts : [];
    if (!acc.length) return null;
    const toks = words(q).filter(t => t.length >= 3 && !GENERIC_ACCOUNT.has(t) && !STOP.has(t));
    const hit = acc.filter(a => {
      const spec = normalize(a.name + ' ' + (a.bank || '')).split(' ').filter(w => w.length >= 2 && !GENERIC_ACCOUNT.has(w));
      return spec.length > 0 && spec.some(w => toks.includes(w) || (w.length >= 4 && q.includes(w)));
    });
    if (!hit.length) return null;
    const L = [];
    hit.forEach(a => {
      L.push(`**${a.name}** (${a.type === 'bank' ? 'حساب بانکی' : a.type === 'cash' ? 'صندوق' : 'حساب'}${a.active === false ? '، غیرفعال' : ''})`);
      if (a.bank) L.push(`بانک: ${a.bank}`);
      L.push(`موجودی فعلی: ${money(a.balance)}`);
      if (number(a.opening) || a.openingDate) L.push(`موجودی افتتاحیه: ${money(a.opening)}${a.openingDate ? ' در تاریخ ' + a.openingDate : ''}`);
      L.push(`تغییر نسبت به افتتاحیه: ${money(number(a.balance) - number(a.opening))}`);
    });
    const total = acc.filter(a => a.active !== false).reduce((s, a) => s + number(a.balance), 0);
    L.push(`جمع موجودی همهٔ حساب‌های فعال: ${money(total)}`);
    if (number(hit[0].balance) < 0) L.push('توجه: موجودی منفی است؛ ثبت دریافت‌ها و انتقال‌ها را بررسی کنید.');
    return L.join('\n');
  }

  function extAnswer(q, qn, ctx, question) {
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const classCtx = Array.isArray(ctx.classes) && ctx.classes.length;
    const moneyWord = /هزینه|خرج|مخارج|دریافتی|درآمد|وصول|دریافت|مجموع|جمع/.test(q);

    // deleted students / deleted debts
    if (/حذف ?شده|حذف ?گردیده|پاک ?شده|حذفی/.test(q)) {
      if (/دانش آموز|شاگرد|دانش آموزان/.test(q)) return deletedStudentsAnswer(q, ctx);
      if (/تراکنش|بدهی|مطالبه|قسط|سند/.test(q)) { const d = deletedTransactionsAnswer(q, ctx); if (d) return d; }
    }
    // payslip of one employee / month
    if (/فیش|حقوق|دستمزد|خالص|ناخالص|کسورات|اضافه ?کار|حق مسئولیت/.test(q) && payrollRows(ctx).length) {
      const a = payslipAnswer(qn, ctx); if (a) return a;
      if (/فیش/.test(q) && !findStaff(qn, ctx).length) { const m = payrollMonthAnswer(q, ctx); if (m) return m; }
    }
    // employee personal & job information
    if (Array.isArray(ctx.staff) && ctx.staff.length && /اطلاعات|مشخصات|پرونده|سمت|سابقه|شغل|استخدام|تلفن|شماره تماس|کد ملی|آدرس|نشانی|متاهل|مجرد|فرزند|تولد|پدر|بیمه|شبا|وضعیت/.test(q) && !/دانش آموز|شهریه|بدهی/.test(q)) {
      let st = exactPerson(qn, ctx.staff, 'name');
      if (!st.length && !/مالی|شهریه|بدهی/.test(q) && !personMatches(qn, students, 'student').length) st = findStaff(qn, ctx);
      if (st.length === 1) return employeeProfileAnswer(st[0], ctx, q);
      if (st.length > 1 && /اطلاعات|مشخصات|پرونده/.test(q)) return st.slice(0, 5).map(e => employeeProfileAnswer(e, ctx, q)).join('\n\n---\n\n');
    }
    // class count
    if (classCtx && /(?:تعداد|چند|کل).{0,12}(?:کلاس|پایه)|(?:کلاس|پایه) ?ها/.test(q) && !/بدهی|مانده|مقایسه|رتبه|وصول|بدهکار|پرداخت|شهریه|معوق|دانش آموز(?:ان)? کلاس/.test(q) && !resolveClasses(q, ctx).length) return classCountAnswer(ctx);
    // class-bound questions
    const classes = classCtx ? resolveClasses(q, ctx) : [];
    if (classes.length) {
      if (/شهریه|مطالبه|وصول|دریافتی|درصد|جمع|مجموع/.test(q) && !/بدهکار|مقایسه|بیشترین|کمترین|کدام|فهرست دانش|اسامی|لیست دانش/.test(q)) return classTuitionAnswer(q, ctx, classes);
      if (/فهرست|لیست|اسامی|نام |دانش آموزان|دانش آموزها|بچه ها|کیا|چند نفر|تعداد/.test(q) && !/بدهکار|مقایسه|بیشترین|کمترین|کدام|معوق|وصول/.test(q)) {
        if (/چند نفر|تعداد/.test(q) && !/فهرست|لیست|اسامی/.test(q)) return `**${classLabelList(classes)}**\nتعداد دانش‌آموزان: ${faCount(studentsOf(ctx, classes).length)} نفر${classes.length > 1 ? '\n' + classes.map(c => `• ${c.name}: ${faCount(students.filter(s => s.class === c.name).length)} نفر`).join('\n') : ''}`;
        return classListAnswer(q, ctx, classes);
      }
    }
    // account by name
    if (/موجودی|مانده|وضعیت|حساب|بانک|صندوق/.test(q) && !/شهریه|دانش آموز|بدهی|بدهکار/.test(q)) { const a = accountDetailAnswer(q, ctx); if (a) return a; }
    const hasPeriodOrHead = periodsOf(q, ctx, expenseRows(ctx).concat(incomeRows(ctx))).length > 0;
    const trend = /روند|مقایسه|ماه های اخیر|تغییر/.test(q);
    // net of period
    if (/منهای|خالص|سود|زیان|تفاوت|اختلاف|مازاد|کسری/.test(q) && /هزینه|درآمد|دریافتی|وصول/.test(q) && hasPeriodOrHead && !/فیش|حقوق/.test(q)) return periodNetAnswer(q, ctx);
    // head report
    if ((/سرفصل|گزارش/.test(q) || (headIn(q, ctx) && moneyWord)) && !/حقوق پایه|میانگین|بیشترین|کمترین|بالاترین|کارکنان|کارمند|معلم|پرسنل|بدهکار/.test(q)) {
      const h = headIn(q, ctx);
      if (h && !trend && !(resolveClasses(q, ctx).length)) { const a = headReportAnswer(q, ctx); if (a) return a; }
    }
    // expense / income totals in a period
    if (!trend && /هزینه|خرج|مخارج/.test(q) && /جمع|مجموع|کل|چقدر|چند|مبلغ|گزارش|فهرست|لیست/.test(q) && (hasPeriodOrHead || /جمع|مجموع|کل/.test(q)) && !/میانگین|حقوق کارکنان|جمع حقوق/.test(q)) return expenseTotalAnswer(q, ctx);
    if (!trend && /دریافتی|درآمد|وصولی|وصول شده|دریافت شده/.test(q) && /جمع|مجموع|کل|چقدر|چند|مبلغ|گزارش/.test(q) && hasPeriodOrHead && !/پیش بینی|آینده|بعد/.test(q)) return incomeTotalAnswer(q, ctx);
    return null;
  }

  /* ===== offline question understanding (2.8.7) =====
     The older rules answered a fixed list of sentence shapes. This planner reads ANY question the way a person would:
     1) which table is it about (students, staff, payments, expenses, payslips)  2) which number (debt, paid, salary …)
     3) which operation (count, sum, average, highest/lowest, list, percentage, by group)  4) which conditions (class, gender,
     position, month, amount, status …).  Then it computes the answer from the stored data — nothing is guessed.
     It returns null when it is not sure, so the older specialised answers still get their turn. */
  const MONTH_ORD = { اول: 'فروردین', دوم: 'اردیبهشت', سوم: 'خرداد', چهارم: 'تیر', پنجم: 'مرداد', ششم: 'شهریور', هفتم: 'مهر', هشتم: 'آبان', نهم: 'آذر', دهم: 'دی', یازدهم: 'بهمن', دوازدهم: 'اسفند' };
  function monthOrdinals(q) { return q.replace(/(?:^| )ماه (اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|یازدهم|دوازدهم)(?: |$)/g, (m, o) => ' ' + MONTH_ORD[o] + ' '); }
  const REL_AVG = /(?:(?:بیشتر|بالاتر|بیش|کمتر|پایین ?تر) از (?:میانگین|متوسط)|از (?:میانگین|متوسط) (?:بیشتر|بالاتر|کمتر|پایین ?تر))/;
  const REL_UP = /(?:بیشتر|بالاتر|بیش)/;
  const QP_SUFFIX = ['ها', 'ان', 'های', 'ی', 'ین', 'ام'];
  const qForm = (t, b) => t === b || (t.startsWith(b) && QP_SUFFIX.includes(t.slice(b.length)));
  const qHas = (toks, bases) => toks.some(t => bases.some(b => qForm(t, b)));
  const qFmtPct = r => (r * 100).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + '٪';
  const QP_LABEL = { remaining: 'ماندهٔ بدهی', overdue: 'مبلغ معوق', paid: 'مبلغ پرداختی', assessed: 'مبلغ مطالبه‌شده', rate: 'درصد وصول', baseSalary: 'حقوق پایه', allowances: 'مزایا', years: 'سابقهٔ کار (سال)', amount: 'مبلغ', net: 'خالص حقوق', gross: 'ناخالص حقوق', count: 'تعداد' };
  const QP_MONEY = new Set(['remaining', 'overdue', 'paid', 'assessed', 'baseSalary', 'allowances', 'amount', 'net', 'gross']);
  const qVal = (field, v) => field === 'count' ? faCount(v) + ' مورد' : field === 'rate' ? qFmtPct(v) : field === 'years' ? faCount(Math.round(v * 10) / 10) + ' سال' : money(v);

  function qGenderWords(q) {
    return {
      f: /(?:^| )(?:دختر|دختران|دخترها|دختر ها|خانم|خانم ها|زن|زنان)(?: |$)/.test(q),
      m: /(?:^| )(?:پسر|پسران|پسرها|پسر ها|آقا|آقایان|مرد|مردان)(?: |$)/.test(q)
    };
  }
  function qTopN(q) {
    const m = q.match(/(?:^| )(\d{1,3})\s*(?:نفر|تا|مورد|کلاس|بدهکار)?\s*(?:اول|برتر|بالا|آخر|بیشترین|کمترین)/) || q.match(/(?:^| )(?:اولین|برترین|آخرین)\s*(\d{1,3})/);
    if (m) return Number(m[1]);
    const w = Object.keys(WORD_NUM).find(k => new RegExp('(?:^| )' + k + '\\s*(?:نفر|تا|مورد)?\\s*(?:اول|برتر|بالا|آخر|بدترین|بهترین|بدهکار|کلاس|پایه|سرفصل)').test(q));
    return w ? WORD_NUM[w] : 0;
  }
  function qDate(r) { return dateParts(r.date); }

  function qEntity(q, toks, ctx) {
    const staffPos = [...new Set((ctx.staff || []).map(x => normalize(x.position)).filter(x => x.length >= 3))];
    const posHit = staffPos.some(p => toks.some(t => qForm(t, p)));
    const staffWord = posHit || qHas(toks, ['کارمند', 'کارکنان', 'پرسنل', 'معلم', 'معاون', 'خدمتگزار', 'نگهبان', 'مشاور', 'دبیر', 'مربی', 'کادر', 'همکار', 'مدیر', 'خدمه']);
    const studentWord = qHas(toks, ['شاگرد', 'بدهکار', 'اولیا']) || /دانش آموز|(?:^| )بچه/.test(q);
    if (/فیش/.test(q)) return 'R';
    const salary = /حقوق|دستمزد|(?:^| )مزد(?: |$)/.test(q);
    if (salary) {
      if (staffWord || !/هزینه|خرج|مخارج|درآمد|دریافت/.test(q)) return 'T';
      return 'E';
    }
    if (/(?:از|توسط) (?:اولیا|والدین|ولی|دانش آموز).*(?:گرفت|دریافت|وصول)|(?:گرفته|گرفتیم|گرفتن|وصول کرده|دریافت کرده) (?:ایم|ایم)?|پول.*(?:گرفت|دریافت|وصول)/.test(q) && !/بدهی|بدهکار|مانده/.test(q)) return 'P';
    if (staffWord && !studentWord) return 'T';
    if (/هزینه|خرج|مخارج|مصرف/.test(q)) return 'E';
    { const g = qGenderWords(q); if ((g.f || g.m) && !staffWord) return 'S'; }
    if (studentWord || /بدهی|بدهکار|مانده|شهریه|معوق|تسویه|مطالبات|وصول|(?:^| )پایه(?: |$)|(?:^| )کلاس(?: |$)/.test(q)) return 'S';
    if (/پرداخت|دریافت|درآمد|واریز|پول|گرفته|گرفتیم|وصولی/.test(q)) return 'P';
    return null;
  }

  function qOps(q) {
    const rate = /درصد وصول|نرخ وصول|(?:بهترین|بدترین|ضعیف ?ترین|بالاترین|پایین ?ترین).{0,22}(?:وصول|پرداخت)|از (?:نظر|لحاظ) (?:وصول|پرداخت)|وصول (?:شده )?چند درصد|چند درصد.*(?:وصول|پرداخت)/.test(q);
    const percent = /چند درصد|درصد|نسبت/.test(q);
    const hi = /بیشترین|بالاترین|گران ?ترین|بزرگ ?ترین|زیاد ?ترین|پر ?حقوق ?ترین|پردرآمد ?ترین|بدهکار ?ترین|بیشتر از همه|ماکزیمم|(?:بهترین|بدترین|ضعیف ?ترین) (?:کلاس|پایه)/.test(q) && !/کمترین/.test(q);
    const lo = /کمترین|پایین ?ترین|کوچک ?ترین|ارزان ?ترین|کم ?حقوق ?ترین|کم ?بدهی ?ترین|کمتر از همه|مینیمم/.test(q);
    const avg = /میانگین|متوسط|معدل/.test(q);
    const count = /(?:^| )چند(?:ین)?(?: |$)|تعداد|شمار|چند تا|چندتا|چند نفر|چند کلاس/.test(q) && !/چند درصد|چند تومان|چند ریال/.test(q);
    const sum = /(?:^| )(?:جمع|مجموع|کل)(?: |$)|روی هم|جمعا|مجموعا|چقدر|چه مقدار|چه میزان|چند تومان|چند ریال|چند میلیون/.test(q);
    const list = /فهرست|لیست|نشان بده|اسامی|(?:^| )نام (?:ها|دانش|کارم|معلم)|کیست|کیه|کیا|کی ها|چه کسانی|چه کسایی|کدام (?:دانش|کارم|معلم|بدهکار)|آخرین/.test(q);
    return { rate, percent, hi, lo, avg, count, sum, list };
  }

  function qDims(q, kind) {
    const both = qGenderWords(q); 
    const ok = {
      S: ['class', 'grade', 'gender'], T: ['position', 'gender', 'insured'], E: ['category', 'month'],
      P: ['category', 'month', 'method', 'class'], R: ['month', 'status']
    }[kind] || [];
    const cue = /به تفکیک|بر اساس|بر حسب|برای هر|(?:^| )هر (?:کلاس|پایه|سمت|ماه|سرفصل|دسته|روش)|(?:^| )کدام (?:کلاس|پایه|سمت|سرفصل|ماه|روش|دسته|بخش)|(?:بهترین|بدترین|ضعیف ?ترین|بدهکار ?ترین) (?:کلاس|پایه)|(?:کلاس|پایه|سمت|سرفصل|ماه) ?ها(?:ی)?/.test(q);
    const pick = [];
    if (/(?:^| )کلاس(?: ?ها)?(?: |$)/.test(q) && ok.includes('class')) pick.push('class');
    if (/(?:^| )پایه(?: ?ها)?(?: |$)/.test(q) && ok.includes('grade')) pick.push('grade');
    if (/(?:^| )(?:سمت|شغل)(?: ?ها)?(?: |$)/.test(q) && ok.includes('position')) pick.push('position');
    if (/(?:^| )(?:سرفصل|دسته|بخش)(?: ?ها)?(?: |$)/.test(q) && ok.includes('category')) pick.push('category');
    if (/(?:^| )ماه(?: ?ها)?(?: |$)|ماهانه|هر ماه/.test(q) && ok.includes('month')) pick.push('month');
    if (/(?:^| )(?:روش|نحوه)(?: ?ها)?(?: |$)/.test(q) && ok.includes('method')) pick.push('method');
    if (both.f && both.m && ok.includes('gender')) return 'gender';
    if (/جنسیت/.test(q) && ok.includes('gender')) return 'gender';
    if (!cue) return null;
    return pick[0] || null;
  }

  function qGroupKey(kind, dim, r) {
    switch (dim) {
      case 'class': return r.class || 'بدون کلاس';
      case 'grade': return String(r.class || 'بدون پایه').split(' - ')[0];
      case 'gender': return normalize(r.gender) === 'زن' ? (r.student !== undefined ? 'دختر' : 'زن') : normalize(r.gender) === 'مرد' ? (r.student !== undefined ? 'پسر' : 'مرد') : 'نامشخص';
      case 'position': return r.position || 'سمت ثبت نشده';
      case 'insured': return r.insured === false ? 'بدون بیمه' : 'بیمه‌شده';
      case 'category': return r.category || 'سایر';
      case 'month': { const d = qDate(r) || (r.year ? { y: r.year, m: r.month } : null); return d && d.m >= 1 && d.m <= 12 ? monthName(d.y + '/' + d.m) : 'بدون تاریخ'; }
      case 'method': return r.method || 'نامشخص';
      case 'status': return r.status === 'paid' ? 'پرداخت‌شده' : 'منتظر پرداخت';
      default: return '—';
    }
  }

  function qRowLine(kind, r, field, i) {
    const n = (i + 1) + '. ';
    if (kind === 'S') return `${n}${r.student} (${r.class || '—'}) — ${QP_LABEL[field] || 'ماندهٔ بدهی'}: ${money(r[field === 'rate' ? 'paid' : field])}`;
    if (kind === 'T') return `${n}${r.name} — ${r.position || 'سمت ثبت نشده'}${r.active === false ? ' (غیرفعال)' : ''} — ${QP_LABEL[field] || 'حقوق پایه'}: ${field === 'years' ? qVal('years', r.years) : money(r[field] != null ? r[field] : r.baseSalary)}`;
    if (kind === 'E') return `${n}${r.date || 'بدون تاریخ'} — ${r.category || 'سایر'} — ${money(r.amount)}${r.employee ? ' — ' + r.employee : ''}${r.note ? ' — ' + r.note : ''}`;
    if (kind === 'P') return `${n}${r.date || 'بدون تاریخ'} — ${r.student || ''}${r.class && r.class !== '—' ? ' (' + r.class + ')' : ''} — ${r.category || ''} — ${money(r.refund ? -r.amount : r.amount)}${r.method ? ' — ' + r.method : ''}`;
    if (kind === 'R') return `${n}${r.employee || 'کارمند'} — ${monthName(r.year + '/' + r.month)} — خالص ${money(r.net)} — ${r.status === 'paid' ? 'پرداخت‌شده' : 'منتظر پرداخت'}`;
    return n + JSON.stringify(r);
  }

  const qNumGet = (kind, field) => r => {
    if (field === 'count') return 1;
    if (field === 'rate') return NaN;
    if (kind === 'P' && field === 'amount') return r.refund ? -number(r.amount) : number(r.amount);
    return number(r[field]);
  };
  function qAggregate(rows, fn, kind, field) {
    if (fn === 'count' || field === 'count') return rows.length;
    if (field === 'rate') { const a = rows.reduce((s, x) => s + number(x.assessed), 0); return a > 0 ? rows.reduce((s, x) => s + number(x.paid), 0) / a : 0; }
    const g = qNumGet(kind, field), v = rows.map(g);
    if (!v.length) return 0;
    if (fn === 'sum') return v.reduce((a, b) => a + b, 0);
    if (fn === 'avg') return v.reduce((a, b) => a + b, 0) / v.length;
    if (fn === 'max') return Math.max(...v);
    if (fn === 'min') return Math.min(...v);
    return 0;
  }

  function queryAnswer(q, ctx, question, early) {
    const toks = q.split(' ').filter(Boolean);
    const s = ctx.summary || {};
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    const pays = Array.isArray(ctx.payments) ? ctx.payments : [];
    const exps = Array.isArray(ctx.expenses) ? ctx.expenses : [];
    const slips = payrollRows(ctx);
    const tdy = jToday(ctx);

    // —— whole-school questions that combine two numbers ——
    const income = pays.reduce((a, x) => a + (x.refund ? -number(x.amount) : number(x.amount)), 0);
    const spent = exps.reduce((a, x) => a + number(x.amount), 0);
    if (/سود کرده|ضرر کرده|سود یا ضرر|ضرر یا سود|سود ?ده|زیان ?ده|مازاد یا کسری|سود و زیان|ضرر داریم|سود داریم|ضرر می ?کنیم|سود می ?کنیم/.test(q)) {
      const net = income - spent;
      return [`**${net >= 0 ? 'مازاد' : 'کسری'} دریافتی نسبت به هزینه‌ها**`, `کل دریافتی ثبت‌شده: ${money(income)}`, `کل هزینه‌های ثبت‌شده: ${money(spent)}`, `${net >= 0 ? 'مازاد' : 'کسری'}: ${money(Math.abs(net))}`, 'این مقایسه فقط بر پایهٔ دریافتی‌ها و هزینه‌های ثبت‌شده است و جریان خالص حساب بانکی یا سود قطعی نیست؛ ماندهٔ مطالبات هنوز وصول نشده است.'].join('\n');
    }
    if (/اگر (?:همه|تمام).*(?:پرداخت|تسویه) (?:کنند|کنن|کنیم)|(?:چقدر|چه مقدار) (?:دیگر )?(?:وصول|وارد) می ?شود|مطالبات وصول ?نشده چقدر/.test(q)) {
      const rows = students.filter(x => number(x.remaining) > 0);
      return [`**اگر همهٔ بدهکاران بدهی‌شان را بپردازند**`, `دانش‌آموزان بدهکار: ${faCount(rows.length)} نفر`, `مبلغ قابل وصول: ${money(rows.reduce((a, x) => a + number(x.remaining), 0))}`, `از این مبلغ ${money(rows.reduce((a, x) => a + number(x.overdue), 0))} سررسید گذشته است.`].join('\n');
    }
    const ratio = q.match(/نسبت (.+?) به (.+)$/);
    if (ratio) {
      const operand = t => {
        if (/حقوق|دستمزد/.test(t)) return { label: 'هزینهٔ حقوق', v: exps.filter(x => /حقوق|دستمزد/.test(normalize(x.category))).reduce((a, x) => a + number(x.amount), 0) };
        if (/هزینه|خرج|مخارج/.test(t)) return { label: 'کل هزینه‌ها', v: spent };
        if (/درآمد|دریافت|وصول/.test(t)) return { label: 'کل دریافتی', v: income };
        if (/مطالبات|شهریه|مطالبه/.test(t)) return { label: 'کل مطالبات', v: students.reduce((a, x) => a + number(x.assessed), 0) };
        if (/بدهی|مانده|بدهکار/.test(t)) return { label: 'ماندهٔ بدهی', v: students.reduce((a, x) => a + number(x.remaining), 0) };
        if (/معوق/.test(t)) return { label: 'مبلغ معوق', v: students.reduce((a, x) => a + number(x.overdue), 0) };
        return null;
      };
      const a = operand(ratio[1]), b = operand(ratio[2]);
      if (a && b) return [`**نسبت ${a.label} به ${b.label}**`, `${a.label}: ${money(a.v)}`, `${b.label}: ${money(b.v)}`, b.v > 0 ? `نسبت: ${qFmtPct(a.v / b.v)}` : 'نسبت قابل محاسبه نیست (مخرج صفر است).'].join('\n');
    }
    if ((/لازم|نیاز|بودجه|باید (?:پرداخت|بدهیم)|چقدر پول/.test(q)) && /حقوق/.test(q)) {
      const per = periodsOf(q, ctx, slips.map(r => ({ date: r.year + '/' + r.month + '/1' }))).filter(p => p.m);
      const p = per[0];
      const picked = p ? slips.filter(r => number(r.month) === p.m && (!p.y || number(r.year) === p.y)) : [];
      if (picked.length) {
        const net = picked.reduce((a, r) => a + number(r.net), 0), unpaid = picked.filter(r => r.status !== 'paid');
        return [`**حقوق ${p.label}**`, `فیش‌های ثبت‌شده: ${faCount(picked.length)}`, `جمع خالص: ${money(net)}`, `هنوز پرداخت‌نشده: ${faCount(unpaid.length)} فیش، ${money(unpaid.reduce((a, r) => a + number(r.net), 0))}`].join('\n');
      }
      const act = staff.filter(x => x.active !== false), base = act.reduce((a, x) => a + number(x.baseSalary), 0);
      return [`**برآورد حقوق ${p ? p.label : 'ماه آینده'}**`, `برای این ماه فیشی ثبت نشده است.`, `جمع حقوق پایهٔ ${faCount(act.length)} کارمند فعال: ${money(base)}`, 'این برآورد بدون اضافه‌کاری، مزایا و کسورات است؛ مبلغ نهایی با صدور فیش مشخص می‌شود.'].join('\n');
    }

    if (/روند|مقایسه|تغییر|افزایش|کاهش/.test(q)) return null;
    const kind = qEntity(q, toks, ctx);
    if (!kind) return null;
    const ops = qOps(q);
    const amt = parseAmount(q);
    let dim = qDims(q, kind);
    if (!dim && kind === 'E' && (/کدام (?:هزینه|سرفصل|دسته)|چه هزینه|بزرگ ?ترین هزینه|بیشترین هزینه/.test(q)) && !/یک|تک/.test(q)) dim = 'category';
    const relAvg = REL_AVG.test(q);
    const topN0 = qTopN(q);
    const insWord = kind === 'T' && /بدون بیمه|بیمه ندار|بیمه نشده|بیمه ?شده|بیمه دار/.test(q);
    if (early && !((dim && !(kind === 'S' && dim === 'class')) || (kind === 'T' && (ops.hi || ops.lo || insWord)) || (kind === 'S' && ((ops.percent && !ops.rate) || relAvg || (ops.rate && !dim) || (dim === 'class' && (ops.rate || topN0 > 0)))) || ((kind === 'P' || kind === 'E') && /(?:^| )امروز(?: |$)|(?:^| )دیروز(?: |$)/.test(q)))) return null;
    const topN = qTopN(q);
    const full = /همه|کامل|فهرست کامل|تمام/.test(q);
    const gw = qGenderWords(q);
    const filters = [];           // human labels
    let rows = [], field = 'count', scopeRows = null;

    // ===== students =====
    if (kind === 'S') {
      const qq = gw.f && gw.m ? q.replace(/(?:^| )(?:دختر|دختران|دخترها|پسر|پسران|پسرها|آقا|خانم)(?= |$)/g, ' ') : q;
      const f = parseStudentQuery(qq, ctx);
      f.filters.forEach(x => filters.push(x));
      rows = students.filter(x => f.pred.every(p => p(x)));
      scopeRows = students.filter(x => (f.scope || []).every(p => p(x)));
      if (REL_AVG.test(q)) {
        const key = /معوق/.test(q) ? 'overdue' : /پرداخت/.test(q) && !/بدهی|مانده/.test(q) ? 'paid' : 'remaining', up = REL_UP.test(q);
        const pool = scopeRows.filter(x => key !== 'remaining' || number(x.remaining) > 0 || true);
        const mean = pool.length ? pool.reduce((a, x) => a + number(x[key]), 0) / pool.length : 0;
        rows = rows.filter(x => up ? number(x[key]) > mean : number(x[key]) < mean);
        filters.push(`${QP_LABEL[key]} ${up ? 'بیشتر' : 'کمتر'} از میانگین (${money(mean)})`);
      }
      const debtWord = /بدهی|بدهکار|مانده|باقی ?مانده|طلب/.test(q), overWord = /معوق|سررسید گذشته|عقب افتاده|دیرکرد/.test(q);
      const paidWord = /پرداختی|پرداخت کرده|داده اند|وصول شده|دریافتی|پرداخت شده/.test(q), assWord = /شهریه|مطالبه|مطالبات|تعهد/.test(q);
      field = ops.rate ? 'rate' : overWord && !debtWord ? 'overdue' : paidWord && !debtWord ? 'paid' : assWord && !debtWord && !paidWord ? 'assessed' : 'remaining';
      if (f.sortKey && f.sortKey !== 'remaining' && !ops.rate) field = f.sortKey;
      if (field === 'remaining' && /بدهکار|بدهی/.test(q) && !f.debtor && !f.status && !f.inst && !ops.count && !dim && !(ops.percent && !ops.rate)) { /* debt questions concern debtors only */ }
    }
    // ===== staff =====
    else if (kind === 'T') {
      let rs = staff.map(x => Object.assign({}, x, { years: (() => { const d = dateParts(x.workingSince); return d && tdy ? Math.max(0, (tdy.y - d.y) + (tdy.m - d.m) / 12) : 0; })() }));
      const positions = [...new Set(rs.map(x => normalize(x.position)).filter(x => x.length >= 3))];
      const posHit = positions.filter(p => toks.some(t => qForm(t, p)));
      if (posHit.length) { rs = rs.filter(x => posHit.includes(normalize(x.position))); filters.push('سمت ' + posHit.join('، ')); }
      else if (qHas(toks, ['معلم', 'مدیر', 'معاون', 'خدمتگزار', 'نگهبان', 'مشاور', 'دبیر', 'مربی']) && !/کارمند|کارکنان|پرسنل/.test(q)) {
        const w = toks.find(t => ['معلم', 'مدیر', 'معاون', 'خدمتگزار', 'نگهبان', 'مشاور', 'دبیر', 'مربی'].some(b => qForm(t, b)));
        return `**کارکنان — سمت ${w}**\nکارمندی با این سمت در برنامه ثبت نشده است. سمت‌های ثبت‌شده: ${positions.length ? positions.join('، ') : 'هیچ'}.`;
      }
      if (gw.f && !gw.m) { rs = rs.filter(x => normalize(x.gender) === 'زن'); filters.push('زن'); }
      else if (gw.m && !gw.f) { rs = rs.filter(x => normalize(x.gender) === 'مرد'); filters.push('مرد'); }
      if (/غیر ?فعال|اخراج|ترک کار/.test(q)) { rs = rs.filter(x => x.active === false); filters.push('غیرفعال'); }
      else if (!/همه|کل کارکنان|تمام کارکنان|ثبت ?شده/.test(q)) { rs = rs.filter(x => x.active !== false); filters.push('فعال'); }
      if (/بدون بیمه|بیمه ندار|بیمه نیست|بیمه نشده/.test(q)) { rs = rs.filter(x => x.insured === false); filters.push('بدون بیمه'); }
      else if (/بیمه ?شده|بیمه دار|دارای بیمه/.test(q)) { rs = rs.filter(x => x.insured !== false); filters.push('بیمه‌شده'); }
      field = /مزایا/.test(q) ? 'allowances' : /سابقه/.test(q) ? 'years' : 'baseSalary';
      if (amt && field === 'baseSalary') { rs = rs.filter(x => amt.op === 'gt' ? (amt.inclusive ? number(x.baseSalary) >= amt.value : number(x.baseSalary) > amt.value) : (amt.inclusive ? number(x.baseSalary) <= amt.value : number(x.baseSalary) < amt.value)); filters.push('حقوق پایه' + (amt.op === 'gt' ? ' بیشتر از ' : ' کمتر از ') + money(amt.value)); }
      if (REL_AVG.test(q) && rs.length) {
        const m = rs.reduce((a, x) => a + number(x[field]), 0) / rs.length, up = REL_UP.test(q);
        rs = rs.filter(x => up ? number(x[field]) > m : number(x[field]) < m); filters.push((up ? 'بالاتر' : 'پایین‌تر') + ' از میانگین (' + (field === 'years' ? qVal(field, m) : money(m)) + ')');
      }
      rows = rs; scopeRows = rs;
    }
    // ===== expenses / payments / payslips: date, category, method filters =====
    else {
      let base = kind === 'E' ? exps : kind === 'P' ? pays : slips.map(r => Object.assign({}, r, { date: r.year + '/' + r.month + '/1' }));
      if (kind === 'E') {
        if (/حقوق|دستمزد/.test(q)) { base = base.filter(x => /حقوق|دستمزد/.test(normalize(x.category))); filters.push('سرفصل حقوق و دستمزد'); }
        else {
          const cats = [...new Set(base.map(x => x.category).filter(Boolean))].filter(c => q.includes(normalize(c)));
          if (cats.length) { base = base.filter(x => cats.includes(x.category)); filters.push('سرفصل ' + cats.join('، ')); }
        }
      }
      if (kind === 'P') {
        const cats = [...new Set(base.map(x => x.category).filter(Boolean))].filter(c => q.includes(normalize(c)));
        if (cats.length) { base = base.filter(x => cats.includes(x.category)); filters.push('سرفصل ' + cats.join('، ')); }
        const methods = [...new Set(base.map(x => x.method).filter(Boolean))].filter(m => q.includes(normalize(m)));
        if (methods.length) { base = base.filter(x => methods.includes(x.method)); filters.push('روش ' + methods.join('، ')); }
        const cf = classFilterOf(q, { students: base.map(x => ({ class: x.class })) });
        if (cf) { base = base.filter(x => cf.match(x.class || '')); filters.push(cf.label); }
      }
      if (kind === 'R') {
        if (/پرداخت ?نشده|منتظر|پرداخت نشده|بلاتکلیف/.test(q)) { base = base.filter(x => x.status !== 'paid'); filters.push('پرداخت‌نشده'); }
        else if (/پرداخت ?شده|تسویه/.test(q)) { base = base.filter(x => x.status === 'paid'); filters.push('پرداخت‌شده'); }
      }
      if (/(?:^| )امروز(?: |$)/.test(q) && tdy) { base = base.filter(x => { const d = qDate(x); return d && d.y === tdy.y && d.m === tdy.m && d.d === tdy.d; }); filters.push('امروز (' + ctx.today + ')'); }
      else {
        const per = periodsOf(q, ctx, base);
        if (per.length) { base = base.filter(x => per.some(p => inPeriod(x.date, p))); filters.push(per.map(p => p.label).join('، ')); }
      }
      if (amt) { base = base.filter(x => { const v = qNumGet(kind, kind === 'R' ? 'net' : 'amount')(x); return amt.op === 'gt' ? (amt.inclusive ? v >= amt.value : v > amt.value) : (amt.inclusive ? v <= amt.value : v < amt.value); }); filters.push('مبلغ' + (amt.op === 'gt' ? ' بیشتر از ' : ' کمتر از ') + money(amt.value)); }
      rows = base; scopeRows = base;
      field = kind === 'R' ? (/ناخالص/.test(q) ? 'gross' : 'net') : 'amount';
    }

    // ===== decide the operation =====
    const subject = { S: 'دانش‌آموزان', T: 'کارکنان', E: 'هزینه‌ها', P: 'دریافتی‌ها', R: 'فیش‌های حقوقی' }[kind];
    const fl = filters.length ? ' — ' + filters.join(' — ') : '';
    const title = x => `**${x}${fl}**`;
    const moneyField = field !== 'count';
    let fn = ops.avg ? 'avg' : ops.hi ? 'max' : ops.lo ? 'min' : ops.percent && kind === 'S' && !ops.rate ? 'percent' : ops.count && !(ops.sum && moneyField && /چقدر|مجموع|جمع/.test(q)) ? 'count' : ops.sum ? 'sum' : ops.list ? 'list' : null;
    if (kind === 'S' && ops.rate) fn = fn === 'max' || fn === 'min' ? fn : 'rate';
    if (relAvg && (kind === 'S' || kind === 'T') && fn === 'avg') fn = ops.count ? 'count' : 'list';
    if (!fn) return null;
    if (fn === 'count' && kind !== 'T') field = 'count';
    if (fn === 'count' && kind === 'T') field = field === 'baseSalary' ? 'count' : field;

    if (fn === 'percent') {
      const den = (scopeRows || students).length, num = rows.length;
      return [title(`درصد ${subject} مطابق شرط`), `${faCount(num)} نفر از ${faCount(den)} دانش‌آموز`, `درصد: ${den ? qFmtPct(num / den) : 'قابل محاسبه نیست (مخرج صفر است)'}`].join('\n');
    }
    if (fn === 'rate') {
      if (dim) { /* handled below as a grouped rate */ } else {
        const r = qAggregate(rows, 'sum', 'S', 'rate');
        return [title('درصد وصول مطالبات'), `مطالبه‌شده: ${money(rows.reduce((a, x) => a + number(x.assessed), 0))}`, `پرداخت‌شده: ${money(rows.reduce((a, x) => a + number(x.paid), 0))}`, `درصد وصول: ${qFmtPct(r)}`].join('\n');
      }
    }
    if (!rows.length) return `${title(subject)}\nموردی با این شرایط پیدا نشد.`;

    // ===== grouped answers =====
    const moneyAsked = /بدهی|بدهکار|مانده|معوق|پرداخت|شهریه|مطالبه|مطالبات|حقوق|هزینه|درآمد|دریافت|وصول|مبلغ|پول|مزایا|خرج/.test(q);
    if (dim && (fn === 'max' || fn === 'min') && !moneyAsked && kind !== 'E' && kind !== 'P') field = 'count';
    if (dim) {
      const groups = new Map();
      rows.forEach(r => { const k = qGroupKey(kind, dim, r); (groups.get(k) || groups.set(k, []).get(k)).push(r); });
      const gfn = fn === 'rate' ? 'rate' : fn === 'count' || field === 'count' ? 'count' : (fn === 'max' || fn === 'min' || fn === 'list') ? 'sum' : fn;
      const gfield = gfn === 'count' ? 'count' : gfn === 'rate' ? 'rate' : field;
      const list = [...groups.entries()].map(([k, rs]) => ({ k, rs, v: qAggregate(rs, gfn === 'rate' ? 'sum' : gfn, kind, gfield) }));
      const asc = fn === 'min' || /بدترین|ضعیف ?ترین|کمترین/.test(q) && gfield === 'rate';
      list.sort((a, b) => asc ? a.v - b.v : b.v - a.v);
      const fmt = v => gfield === 'count' ? faCount(v) + (kind === 'S' || kind === 'T' ? ' نفر' : ' مورد') : qVal(gfield, v);
      const dimLabel = { class: 'کلاس', grade: 'پایه', gender: 'جنسیت', position: 'سمت', insured: 'وضعیت بیمه', category: 'سرفصل', month: 'ماه', method: 'روش پرداخت', status: 'وضعیت' }[dim];
      const what = gfn === 'count' ? 'تعداد' : gfield === 'rate' ? 'درصد وصول' : (gfn === 'avg' ? 'میانگین ' : gfn === 'sum' ? 'جمع ' : '') + QP_LABEL[gfield];
      const lines = [title(`${what} ${subject} به تفکیک ${dimLabel}`)];
      const ranking = fn === 'max' || fn === 'min' || /کدام|بهترین|بدترین/.test(q);
      if (ranking && list.length) lines.push(`پاسخ: ${list[0].k} (${fmt(list[0].v)})`);
      const limit = full ? 200 : topN > 0 ? topN : Math.min(list.length, ranking ? 8 : 30);
      list.slice(0, limit).forEach((g, i) => lines.push(`${i + 1}. ${g.k}: ${fmt(g.v)}${gfn !== 'count' ? ' (' + faCount(g.rs.length) + ' مورد)' : ''}`));
      if (list.length > limit) lines.push(`${faCount(limit)} مورد از ${faCount(list.length)} گروه نمایش داده شد.`);
      if (gfn === 'sum' || gfn === 'count') lines.push(`جمع کل: ${fmt(qAggregate(rows, gfn, kind, gfield))}`);
      return lines.join('\n');
    }

    // ===== ungrouped answers =====
    const lim = full ? 200 : topN > 0 ? topN : 0;
    const showRows = (arr, n) => arr.slice(0, n).map((r, i) => qRowLine(kind, r, field === 'count' ? (kind === 'S' ? 'remaining' : kind === 'T' ? 'baseSalary' : 'amount') : field, i));
    const sortField = field === 'count' ? (kind === 'S' ? 'remaining' : kind === 'T' ? 'baseSalary' : kind === 'R' ? 'net' : 'amount') : field;
    const ordered = () => rows.slice().sort((a, b) => qNumGet(kind, sortField)(b) - qNumGet(kind, sortField)(a));
    if (fn === 'count') {
      const lines = [title(`تعداد ${subject}`), `تعداد: ${faCount(rows.length)} ${kind === 'S' || kind === 'T' ? 'نفر' : 'مورد'}${kind === 'S' && scopeRows && scopeRows.length ? ' از ' + faCount(scopeRows.length) + ' دانش‌آموز' : ''}`];
      if (kind === 'S' || kind === 'T') { const n = rows.length; if (n && n <= 12) lines.push(...showRows(ordered(), n)); }
      return lines.join('\n');
    }
    if (fn === 'sum' || fn === 'avg') {
      const v = qAggregate(rows, fn, kind, field);
      const lines = [title(`${subject}`), `${fn === 'avg' ? 'میانگین' : 'جمع'} ${QP_LABEL[field]}: ${qVal(field, v)}`, `تعداد موارد: ${faCount(rows.length)}`];
      if (kind === 'S' && fn === 'sum' && field === 'remaining' && scopeRows) lines.push(`از ${faCount(scopeRows.length)} دانش‌آموز، ${faCount(rows.filter(x => number(x.remaining) > 0).length)} نفر بدهی دارند.`);
      return lines.join('\n');
    }
    if (fn === 'max' || fn === 'min') {
      const arr = ordered(); const pick = fn === 'min' ? arr.slice().reverse() : arr;
      const n = lim || (/کدام|کی(?:ست|ه)?|چه کسی/.test(q) && !/کسانی|ها(?: |$)/.test(q) ? 1 : 5);
      const top = pick[0];
      const lines = [title(`${fn === 'max' ? 'بیشترین' : 'کمترین'} ${QP_LABEL[field === 'count' ? sortField : field]} — ${subject}`)];
      lines.push(`پاسخ: ${kind === 'S' ? top.student : kind === 'T' ? top.name : kind === 'R' ? top.employee : (top.category || top.date || '')} — ${qVal(field === 'count' ? sortField : field, qNumGet(kind, sortField)(top))}`);
      if (n > 1 || pick.length > 1) lines.push(...showRows(pick, Math.min(Math.max(n, 3), pick.length)));
      return lines.join('\n');
    }
    if (fn === 'list') {
      const latest = /آخرین/.test(q) && (kind === 'P' || kind === 'E');
      const arr = latest ? rows.slice().sort((a, b) => String(toAscii(b.date)).localeCompare(String(toAscii(a.date)))) : (kind === 'S' || kind === 'T' ? ordered() : rows);
      const n = lim || Math.min(arr.length, latest ? 10 : kind === 'E' || kind === 'P' ? 15 : 25);
      const lines = [title(`${latest ? 'آخرین ' : ''}${subject}`), `تعداد: ${faCount(rows.length)}`];
      lines.push(...showRows(arr, n));
      if (arr.length > n) lines.push(`${faCount(n)} مورد از ${faCount(arr.length)} مورد نمایش داده شد؛ برای فهرست کامل بنویسید «فهرست کامل».`);
      return lines.join('\n');
    }
    return null;
  }

  function analyzeOne(question, context, history) {
    const q = monthOrdinals(normalize(question)), ctx = context || {}, s = ctx.summary || {};
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const expenses = Array.isArray(ctx.expenses) ? ctx.expenses : [];
    const staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    if (!q) return 'لطفاً پرسش خود را بنویسید؛ برای هر پرسش، بر پایهٔ اطلاعات موجود پاسخ می‌دهم یا دقیقاً می‌گویم کدام داده ثبت نشده است.';
    if (/ماه جاری|این ماه|همین ماه|ماه حاضر|ماه فعلی|ماه گذشته|ماه قبل|ماه پیش/.test(q) && /هزینه|خرج|مخارج|مصرف|حقوق|درآمد|دریافت|واریز|شهریه|پرداخت|تراکنش|فیش/.test(q) && !jToday(ctx)) return 'برای تشخیص «ماه جاری/گذشته» تاریخ امروز در دادهٔ برنامه موجود نیست؛ لطفاً نام ماه یا سال و ماه را صریح بنویسید.';
    if (/(?:چه|چی) (?:کار ?هایی|کارا|سوال ?هایی|پرسش ?هایی|چیزهایی).*(?:بلدی|بلد|می ?توانی|میتونی|از تو|برمی ?آید|برمیاد|انجام می ?دهی)|قابلیت ?ها|امکانات|^راهنما$|^کمک$|چطور (?:می ?توانم|میتونم) از تو/.test(q) || /(?:این|همین) (?:سامانه|برنامه|نرم ?افزار|سیستم|مدرسه ?یار|دستیار).*(?:چه کار|چه کارهایی|چیست|چیه|چی هست|به چه درد|برای چیست|چه امکاناتی|قابلیت)|^(?:مدرسه ?یار|ستیا) (?:چیست|چیه)$/.test(q)) return capabilities();
    if (/(?:^| )(?:امن|امنه|امنیت|امنیتی|محرمانه|رمزنگاری|رمز ?گذاری|هک|هکر)(?: |$)|لو (?:می ?رود|نمی ?رود|میره)|سرقت اطلاعات|اطلاعات.*(?:کجا|ذخیره می ?شود|ذخیره میشه)|(?:نیاز|احتیاج).*اینترنت|(?:^| )(?:آفلاین|بدون اینترنت|اینترنتی|آنلاین)(?: |$)/.test(q) && /اطلاعات|داده|برنامه|سامانه|ستیا|مدرسه ?یار|اینترنت|امن|پرسش|سوال/.test(q)) return 'درباره امنیت و اینترنت:\n• اطلاعات مدرسه روی همین دستگاه ذخیره می‌شود و به‌صورت رمزگذاری‌شده نگهداری می‌شود.\n• برنامه و من (ستیا) بدون اینترنت کار می‌کنیم؛ پاسخ‌ها از روی اطلاعات ثبت‌شده در همین برنامه محاسبه می‌شود و پرسش‌های شما به جایی ارسال نمی‌شود.\n• فقط اگر در نسخهٔ اندروید از میکروفون برای گفتن پرسش استفاده کنید، تبدیل صدا به نوشته را سرویس گفتار گوگل انجام می‌دهد؛ تایپ کردن پرسش هیچ ارتباط اینترنتی لازم ندارد.\n• برای محافظت از اطلاعات، فایل پشتیبان بگیرید و رمز حساب مدیر را فقط به افراد مورد اعتماد بدهید.';
    if (FOLLOW_UP.test(q)) {
      const who = lastPersonFromHistory(history, q, ctx);
      if (who) return analyzeOne(q.replace(FOLLOW_UP, ' ') + ' ' + normalize(who), ctx, null);
    }
    {
      const gd = guide(), qn0 = prepQuestion(question);
      const dataLike = /مانده|بدهی|بدهکار|چقدر|چند نفر|جمع|مجموع|فهرست|لیست|میانگین|مبلغ|تعداد|فیش|اقساط|حقوق|کارکنان|کارمند|پرسنل|معلم/.test(q);
      const dataStrict = /مانده|بدهی|بدهکار|چقدر|چند نفر|جمع|مجموع|فهرست|لیست|میانگین|مبلغ|تعداد|فیش|اقساط/.test(q);
      const statusAsk = /حقوق|کارکنان|کارمند|پرسنل|معلم|بدهی|بدهکار|هزینه|درآمد|وصول|مالی|اقساط|شهریه|دانش آموز|کلاس|معوق/.test(q) && (/(?:چگونه|چطور) ?(?:است|هست|اند|می ?باشد)$|چطوره$|چگونه ?ست$/.test(q) || /(?:^| )وضعیت /.test(q)) && !/(?:کنم|کنیم|بزنم|بگیرم|بسازم|بنویسم|وارد کنم|ثبت کنم)$/.test(q);
      const strongHow = !statusAsk && /چطور|چطوری|چگونه|چجوری|چه جوری|چه طور|نحوه|راهنما|آموزش|کجا|مراحل|یاد بده|توضیح بده|چکار کنم|چه کار کنم|چی کار کنم/.test(q);
      const personHit = !strongHow && (exactPerson(qn0, staff, 'name').length || exactPerson(qn0, students, 'student').length);
      if (gd && gd.isGuideQuestion(q) && (strongHow || (!dataLike && !personHit))) { const g = gd.answer(question, { edition: ctx.edition }); if (g) return g; }
      if (!(exactPerson(qn0, staff, 'name').length || exactPerson(qn0, students, 'student').length)) {
        const um = q.match(/(?:^| )(پایه|کلاس) (اول|دوم|سوم|چهارم|پنجم|ششم|هفتم|هشتم|نهم|دهم|یازدهم|دوازدهم|\d{1,3})(?: |$)/);
        const cfx = um ? classFilterOf(q, ctx) : null;
        if (um && students.length && ((!cfx && !resolveClasses(q, ctx).length) || (cfx && !students.some(x => cfx.match(x.class || ''))))) {
          const names = [...new Set(students.map(x => x.class).filter(Boolean))].slice(0, 24);
          return `${um[1]} «${um[2]}» در اطلاعات ثبت‌شده پیدا نشد.\n${names.length ? 'کلاس‌های موجود: ' + names.join('، ') : 'هنوز کلاسی ثبت نشده است.'}`;
        }
        const qa = queryAnswer(q, ctx, question, true); if (qa) return qa;
      }
      const ext = extAnswer(q, qn0, ctx, question); if (ext) return ext;
      // A clear "how do I …" question that matches no topic gets the topic menu instead of a data answer or small talk.
      if (gd && strongHow && !personHit && q.split(' ').length >= 3 && !dataStrict && !/دانش آموز|کارمند/.test(q)) return gd.menu();
    }
    if (/خداحافظ|به امید دیدار|فعلا|روز خوش/.test(q)) return 'خداحافظ! هر وقت پرسشی داشتید، من اینجا هستم.';
    if (/ممنون|مرسی|سپاس|دمت گرم|دستت درد نکنه/.test(q)) return 'خواهش می‌کنم! اگر پرسش دیگری دارید بفرمایید.';
    if (/حال شما|حالت چطور|حالتون|چطوری|چطورید|احوال/.test(q)) return 'ممنون، خوبم! آماده‌ام به پرسش‌های مالی مدرسه پاسخ بدهم. چه کمکی از من برمی‌آید؟';
    if (/اسم تو|نام تو|اسمت|کی هستی|تو کی|چه کاری|چه کار می|چکار می/.test(q)) return 'من دستیار هوشمند مدرسه‌یار هستم و بدون نیاز به اینترنت، از روی اطلاعات ثبت‌شده در همین برنامه به پرسش‌های شما دربارهٔ دانش‌آموزان، بدهی و اقساط، درآمد و هزینه‌ها، کارکنان و حقوق پاسخ می‌دهم.';
    if (/سلام|درود|صبح بخیر|ظهر بخیر|عصر بخیر|شب بخیر|وقت بخیر|کمک/.test(q)) return 'سلام! پرسش‌تان را بپرسید. دستیار هوشمند می‌تواند پروندهٔ مالی دانش‌آموزان، اقساط و پرداخت‌ها، بدهی کلاس‌ها، هزینه و درآمد، تراکنش‌های ثبت‌شده، کارکنان و گزارش مالی مدرسه را آفلاین جست‌وجو کند. اگر داده‌ای ثبت نشده باشد، صریح می‌گویم؛ پاسخ ساختگی نمی‌دهم.';
    if (/نمره|آموزش|تحصیلی|غیبت|حضور|کارنامه/.test(q)) return 'در نسخهٔ فعلی، نمرات و حضور و غیاب در برنامه ثبت نمی‌شوند؛ بنابراین این داده برای پاسخ‌گویی در دسترس نیست.';
    if (/چند کلاس|تعداد کلاس|اسم کلاس|نام کلاس|کلاس ها|کلاس‌های/.test(q) && !/بدهی|مانده|مقایسه|رتبه|از نظر|وصول|بهترین|بدترین|بدهکار|پرداخت|شهریه|معوق/.test(q)) { const classes=ctx.classes||[]; return `**کلاس‌های ثبت‌شده**\nتعداد: ${classes.length}\n`+classes.map(c=>`${c.name}${c.grade?' — '+c.grade:''}: ${c.studentCount||0} دانش‌آموز`).join('\n'); }
    if (/فهرست کارکنان|اسم کارکنان|نام کارمند|همه کارکنان|کارکنان مدرسه/.test(q) && !/حقوق|دستمزد|هزینه/.test(q)) { const rows=staff.filter(x=>/غیرفعال|همه/.test(q)||x.active); const lim=detailLimit(q,rows.length,50); return `**کارکنان ${rows.length} نفر**\n`+rows.slice(0,lim).map((x,i)=>`${i+1}. ${x.name} — ${x.position||'سمت ثبت نشده'} — ${x.active?'فعال':'غیرفعال'}`).join('\n'); }
    if (/تعداد دختر|دختران|دانش آموز دختر|پسران|دانش آموز پسر/.test(q) && !/بدهکار|بدهی|لیست|فهرست|اسامی|کدام|معوق|شهریه|پرداخت|قسط|مانده/.test(q)) return classAnswer(q,ctx);

    const qn = prepQuestion(question);
    const exS = exactPerson(qn, staff, 'name'), exT = exactPerson(qn, students, 'student');
    if (exS.length === 1 && (!exT.length || /حقوق|سمت|کارمند|معلم|فیش|بیمه/.test(qn))) return employeeAnswer(exS[0], ctx, qn);
    if (exT.length === 1) { const focus = studentFocus(Object.assign({}, exT[0], { __today: ctx.today }), qn); return (focus ? focus + '\n\n' : '') + studentAnswer(exT[0], qn); }
    if (/کارتابل|منتظر تایید|منتظر تأیید|در انتظار تایید|در انتظار تأیید|تایید نشده|تأیید نشده/.test(q)) return pendingAnswer(ctx);
    if (/(?:وضعیت|خلاصه|گزارش|آمار|بررسی|تحلیل).*(?:حقوق|کارکنان|کارمند|پرسنل)|(?:حقوق|کارکنان|پرسنل).*(?:وضعیت|خلاصه|گزارش|(?:چگونه|چطور) ?(?:است|هست)|چطوره)/.test(q) && !/کنم|کنیم|ثبت|وارد|بزنم|بسازم|ایجاد/.test(q) && !/فیش|بیمه|مالیات|میانگین|متوسط|جمع|مجموع|بیشترین|کمترین|فهرست|لیست|کدام|چند|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|ماه/.test(q)) return payrollOverviewAnswer(q, ctx);
    if (/پیش بینی|وصولی ماه|وصول ماه|درآمد (?:ماه )?(?:آینده|بعد)|دریافتی ماه (?:آینده|بعد)/.test(q) && /وصول|دریافت|درآمد|اقساط|قسط|پیش بینی/.test(q)) return forecastAnswer(q, ctx);
    if (/سن بدهی|معوقات|بدهی های معوق|تحلیل معوق|تحلیل تاخیر|تحلیل تأخیر|چند روز (?:تاخیر|تأخیر|دیر)|دیرکرد/.test(q)) return agingAnswer(q, ctx);
    if (/نزدیک سررسید|سررسید (?:این|امروز|فردا|هفته|ماه|\d)|(?:اقساط|قسط ?های?|قسط) (?:این |همین |دو |۲ |2 )?(?:هفته|امروز|فردا|ماه آینده|ماه بعد|پیش رو|آینده|بعدی)|چه (?:کسانی|کسایی|دانش آموزانی).*(?:قسط|سررسید)|\d+ روز (?:آینده|بعد|دیگر)/.test(q) && !/حقوق/.test(q)) return dueSoonAnswer(q, ctx);
    if (/(?:فیش|حقوق|دستمزد)/.test(q) && /(?:فیش ها|فیش های|جمع حقوق (?:ماه)|حقوق ماه|حقوق کارکنان در|حقوق (?:فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)|فیش (?:ماه|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)|آخرین فیش)/.test(q)) { const pm = payrollMonthAnswer(q, ctx); if (pm) return pm; }
    if (/امروز چه (?:کار|کارهایی)|چه کارهایی (?:باید|لازم|مانده)|اولویت|کارهای امروز|چه چیزی (?:نیاز|باید)|پیگیری (?:امروز|کنم)|چه کار کنم/.test(qn)) return todoAnswer(ctx);
    if (!/(?:دانش آموز|بدهکار|کلاس) [^ ]+ [^ ]+ [^ ]+/.test(qn) && /سود|زیان|تراز|آیا.*(?:خوب|مناسب|مشکل|سالم)|سلامت مالی|نسبت هزینه|وضعیت مالی مدرسه|وضعیت کلی/.test(qn)) return healthAnswer(qn, ctx);
    if (/(?:کل|جمع|مجموع) (?:مطالبات|بدهی|مانده)|مطالبات وصول ?نشده|بدهی کل|کل بدهکاری/.test(qn) && !/دانش آموز|کلاس|پایه/.test(qn)) return receivablesAnswer(ctx);
    if (/درصد وصول|نرخ وصول|چند درصد (?:وصول|پرداخت|شهریه)|وصول شده چند/.test(qn)) return healthAnswer(qn, ctx);
    const cmp = classCompareAnswer(qn, ctx); if (cmp) return cmp;
    const acct = accountsAnswer(qn, ctx); if (acct) return acct;
    const stf = staffSetAnswer(qn, ctx); if (stf) return stf;
    const set = studentSetAnswer(qn, ctx, question); if (set) return set;
    const namedStudents = personMatches(q, students, 'student');
    if (namedStudents.length === 1) return studentAnswer(namedStudents[0], q);
    if (namedStudents.length > 1) {
      if (isStudentProfileQuestion(q)) {
        return `**پروندهٔ مالی همهٔ دانش‌آموزان منطبق با «${q.replace(/پرونده|مالی|ریز|وضعیت|حساب|سوابق|پروفایل/g, '').trim()}»**\nتعداد پرونده‌های منطبق: ${namedStudents.length} نفر\n\n` + namedStudents.map((student, i) => `### پروندهٔ ${i + 1}\n${studentAnswer(student, q)}`).join('\n\n---\n\n');
      }
      return studentChoices(namedStudents);
    }
    if (!personMatches(q, students, 'student').length && !personMatches(q, staff, 'name').length && !/بدهی|مانده|کلاس|هزینه|درآمد|فیش|حقوق ماه|کارتابل|پیش بینی|معوق|سررسید/.test(q)) {
      const fs = fuzzyPeople(q, students, 'student');
      if (fs.length === 1) return studentAnswer(fs[0], q);
      const ff = fuzzyPeople(q, staff, 'name');
      if (ff.length === 1) return employeeAnswer(ff[0], ctx, q);
    }
    const namedStaff = personMatches(q, staff, 'name');
    if (namedStaff.length === 1) return employeeAnswer(namedStaff[0], ctx, q);
    if (namedStaff.length > 1) {
      if (isEmployeeProfileQuestion(q)) {
        return `**پروندهٔ همهٔ کارکنان منطبق با نام واردشده**\nتعداد پرونده‌های منطبق: ${namedStaff.length} نفر\n\n` + namedStaff.map((employee, i) => `### پروندهٔ ${i + 1}\n${employeeAnswer(employee, ctx, q)}`).join('\n\n---\n\n');
      }
      return 'نام واردشده با چند کارمند تطبیق دارد: ' + namedStaff.slice(0,6).map(x => `${x.name} (${x.position || 'سمت ثبت نشده'})`).join('، ') + '. لطفاً سمت یا نام کامل را مشخص کنید.';
    }

    { const ins = insuranceAnswer(question, ctx); if (ins) return ins; }
    if (!/روند|مقایسه|ماهانه|ماه های اخیر|اخیر|تغییر|بیمه|تامین اجتماعی|تأمین اجتماعی|مالیات|فیش/.test(q) && /تراکنش|تاریخ|(?:^| )روز(?: |$)|ماه|فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند|کارت|نقد|واریز|پرداخت|دریافت/.test(q)) {
      const answer=transactionsAnswer(q,ctx); if(answer)return answer;
    }
    if (/روند|مقایسه|ماهانه|ماه های اخیر|اخیر|تغییر/.test(q) && /هزینه|خرج|مصرف|مخارج/.test(q)) return monthlyAnswer(ctx);
    if (/روند|مقایسه|ماهانه|ماه های اخیر|اخیر|تغییر/.test(q) && /درآمد|دریافت|وصول/.test(q)) {
      const months = sortedMonths(ctx.incomeByMonth);
      if (months.length < 2) return months.length ? `فقط یک ماه دارای دریافت ثبت شده است: ${monthName(months[0].key)}، ${money(months[0].amount)}.` : 'اطلاعات ماهانهٔ دریافت‌ها برای مقایسه ثبت نشده است.';
      const a=months[months.length-2],b=months[months.length-1],delta=b.amount-a.amount;
      return `**روند دریافت‌های ثبت‌شده**\n${monthName(a.key)}: ${money(a.amount)}\n${monthName(b.key)}: ${money(b.amount)}\nتغییر: ${delta>0?'افزایش':delta<0?'کاهش':'بدون تغییر'} ${money(Math.abs(delta))} (${a.amount?percent(Math.abs(delta),a.amount):'مخرج ماه قبل صفر است'}).`;
    }
    if (/بیشترین پرداخت|بیشترین دریافتی|بیشترین شهریه|پرداخت بیشتر|کمترین پرداخت/.test(q)) {
      const low=/کمترین پرداخت/.test(q); const rows=students.slice().sort((a,b)=>low?number(a.paid)-number(b.paid):number(b.paid)-number(a.paid));
      const limit=/فهرست|همه|کامل/.test(q)?Math.min(rows.length,50):Math.min(rows.length,10);
      return `**دانش‌آموزان بر اساس مبلغ پرداختی**\n`+rows.slice(0,limit).map((x,i)=>`${i+1}. ${x.student} (${x.class}): پرداخت ${money(x.paid)}، مانده ${money(x.remaining)}`).join('\n')||'اطلاعاتی ثبت نشده است.';
    }
    if (/بیشترین بدهی|بدهی بالا|بدهکارترین/.test(q)) return debtAnswer(q,ctx);
    if (/جمع حقوق|مجموع حقوق|کل حقوق|حقوق کارکنان/.test(q)) {
      const pays=(ctx.expenses||[]).filter(x=>x.payroll);const total=pays.reduce((a,x)=>a+number(x.payroll.netPaid != null ? x.payroll.netPaid : x.amount),0);
      return `**جمع پرداخت‌های حقوق ثبت‌شده**\nتعداد فیش/تراکنش: ${pays.length}\nجمع خالص پرداختی ثبت‌شده: ${money(total)}\nاین مبلغ مربوط به تراکنش‌های ثبت‌شده در زمینهٔ فعلی است.`;
    }
    { const qa = queryAnswer(q, ctx, question, false); if (qa) return qa; }
    const classStats = classAnswer(q, ctx);
    if (classStats) return classStats;
    if (/جمع|کل|مجموع|چقدر|فهرست|لیست/.test(q) && /شهریه|پرداخت|دریافت|وصول/.test(q) && !/بدهی|بدهکار|مانده/.test(q)) { const tx=transactionsAnswer(q,ctx); if(tx)return tx; }
    if (/بدهی|بدهکار|مطالبات|مانده|قسط|شهریه|معوق|وصول/.test(q) && !/هزینه|خرج/.test(q)) return debtAnswer(q, ctx);
    if (/کارمند|کارکنان|پرسنل|معلم/.test(q) && !/حقوق|دستمزد|هزینه|خرج/.test(q)) return `**آمار کارکنان**\nکارکنان ثبت‌شده: ${number(s.staffCount || staff.length)} نفر\nکارکنان فعال: ${number(s.activeStaffCount || staff.filter(x => x.active).length)} نفر\nغیرفعال: ${staff.filter(x=>!x.active).length} نفر`;
    if (/هزینه|خرج|مصرف|مخارج|حقوق|دستمزد/.test(q)) return expenseAnswer(q, ctx);
    if (/مالی|خلاصه|وضعیت مدرسه|درآمد|دریافت|گزارش کلی|چقدر|مدیریتی|وصول|سود|مانده حساب|جریان نقد/.test(q)) return financialAnswer(ctx);
    if (/تراکنش|پرداخت|دریافت|واریز|چه روز|چه تاریخی|در چه تاریخ/.test(q)) {
      const answer=transactionsAnswer(q,ctx); if(answer)return answer;
    }
    if (/دانش آموز|دانش آموزان|دانش آموزی/.test(q)) return `در برنامه ${number(s.studentCount || students.length)} دانش‌آموز ثبت شده است. برای جست‌وجوی فردی، نام او را بنویسید؛ برای کلاس، نام پایه یا کلاس را ذکر کنید. اطلاعات شماره تماس، نشانی و شناسه‌های هویتی از دستیار نمایش داده نمی‌شوند.`;
    if (/مدرسه|سال تحصیلی|چند کلاس|چند پایه/.test(q)) return `**مشخصات کلی برنامه**\nمدرسه: ${ctx.school || 'نام ثبت نشده'}\nسال تحصیلی: ${ctx.schoolYear || 'ثبت نشده'}\nدانش‌آموزان: ${number(s.studentCount)} نفر\nکلاس‌ها: ${number(s.classCount)}\nپایه‌ها: ${number(s.gradeCount)}\nکارکنان: ${number(s.staffCount)} نفر (${number(s.activeStaffCount)} فعال)`;

    const matches=bestMatches(q,ctx);
    if(matches.length){
      const out=['**نزدیک‌ترین اطلاعات ثبت‌شده به پرسش شما**'];
      matches.forEach(m=>{
        if(m.kind==='student') out.push(`• دانش‌آموز ${m.item.student} (${m.item.class}): مانده ${money(m.item.remaining)}، معوق ${money(m.item.overdue)}.`);
        else if(m.kind==='staff') out.push(`• کارمند ${m.item.name}، سمت ${m.item.position||'ثبت نشده'}؛ ${m.item.active?'فعال':'غیرفعال'}.`);
        else out.push(`• ${m.kind==='payment'?'دریافت':'هزینه'} ${m.item.category||'سایر'} در ${m.item.date||'بدون تاریخ'}: ${money(m.item.amount)}.`);
      });
      out.push('اگر منظورتان یکی از این موارد است، نام، تاریخ یا سرفصل را مشخص کنید تا پاسخ دقیق‌تری بدهم.');
      return out.join('\n');
    }
    return 'پرسش شما را دقیق متوجه نشدم. نمونه پرسش‌هایی که پاسخ می‌دهم: «بدهکاران بالای ۱۰ میلیون»، «اقساط این هفته»، «کدام کلاس بیشترین بدهی را دارد؟»، «چند نفر بدهی ندارند؟»، «موجودی صندوق»، «میانگین حقوق معلمان»، «امروز چه کارهایی باید انجام بدهم؟» یا نام کامل یک دانش‌آموز/کارمند.\n\n' + `پرسش شما را بررسی کردم، اما دادهٔ کافی برای پاسخ قطعی پیدا نشد. در حال حاضر ${students.length} پروندهٔ دانش‌آموز (با ریز سرفصل، اقساط و پرداخت‌ها)، ${expenses.length} ردیف هزینه، ${staff.length} پروندهٔ کارکنان و ${Array.isArray(ctx.classes)?ctx.classes.length:0} کلاس در زمینهٔ آفلاین در دسترس است. لطفاً نام فرد، کلاس، سرفصل یا بازهٔ زمانی را ذکر کنید. اگر موضوع دربارهٔ نمرات یا حضور و غیاب است، این بخش‌ها هنوز در برنامه ثبت نمی‌شوند. هیچ عدد یا واقعیتی را حدس نمی‌زنم.`;
  }

  /* ===== whole-question analysis (2.6.0) =====
     A question such as «مانده علی رضایی چقدر است و اقساط معوقش کدام‌اند؟ هزینه‌های مهر هم بگو» holds several requests.
     The single-intent engine used to answer only the first rule that matched a fragment. analyze() now
     1) splits the text into independent requests, 2) lets a short follow-on request inherit the person / class / month of the
     previous one («معوقش»، «پرداخت‌هایش»، «همین کلاس»)، 3) answers each one and 4) joins the answers under numbered headings. */
  const INTENT_WORD = /مانده|بدهی|بدهکار|چقدر|چند|کدام|کدوم|فهرست|لیست|مجموع|جمع|حقوق|هزینه|درآمد|پرداخت|تراکنش|فیش|اقساط|قسط|معوق|بیشترین|کمترین|وضعیت|مقایسه|میانگین|درصد|وصول|موجودی|کارمند|کلاس|دانش آموز|گزارش|نشان بده|بگو|بده|ببین/;
  const MONTH_RE = /فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند/;
  function splitRequests(question) {
    const raw = String(question || '').replace(/\r/g, '\n');
    let parts = raw.split(/[؟?؛;\n]+|(?:\s+و\s+همچنین\s+)|(?:\s+همچنین\s+)|(?:\s+ضمنا\s+)|(?:\s+ضمناً\s+)|(?:\s+علاوه بر این\s+)|(?:\s+سپس\s+)|(?:\s+بعد از آن\s+)|(?:\s+و بعد\s+)/);
    // «… ، و …» / «… و …» split only when the right side is itself a request (starts with an intent word and has ≥ 2 words)
    const out = [];
    parts.forEach(part => {
      const t = part.trim();
      if (!t) return;
      const pieces = t.split(/\s*[،,]\s*|\s+و\s+/);
      if (pieces.length < 2) { out.push(t); return; }
      let cur = pieces[0];
      for (let i = 1; i < pieces.length; i++) {
        const piece = pieces[i].trim();
        const words = normalize(piece).split(' ').filter(Boolean);
        const startsRequest = words.length >= 2 && INTENT_WORD.test(words.slice(0, 3).join(' '));
        const leftWords = normalize(cur).split(' ').filter(Boolean).length;
        if (startsRequest && leftWords >= 2 && INTENT_WORD.test(normalize(cur))) { out.push(cur); cur = piece; }
        else cur += ' و ' + piece;
      }
      out.push(cur);
    });
    return out.map(x => x.trim()).filter(x => normalize(x).split(' ').filter(Boolean).length >= 2);
  }
  function entityOf(text, ctx) {
    const qn = prepQuestion(text);
    const students = Array.isArray(ctx.students) ? ctx.students : [], staff = Array.isArray(ctx.staff) ? ctx.staff : [];
    const st = exactPerson(qn, students, 'student'); if (st.length === 1) return { kind: 'student', text: st[0].student };
    const sf = exactPerson(qn, staff, 'name'); if (sf.length === 1) return { kind: 'staff', text: sf[0].name };
    const q = normalize(text);
    const cl = (Array.isArray(ctx.classes) ? ctx.classes : []).find(c => c && c.name && q.includes(normalize(c.name)));
    if (cl) return { kind: 'class', text: cl.name };
    return null;
  }
  const hasEntity = (text, ctx) => !!entityOf(text, ctx) || MONTH_RE.test(normalize(text));
  // Several records can share one name: list them with enough detail to tell apart, then accept a row number or a class.
  const AMBIGUOUS = 'با چند دانش‌آموز تطبیق دارد';
  function studentChoices(rows) {
    const fa = n => String(n).replace(/\d/g, d => DIGITS[Number(d)]);
    const same = x => rows.filter(y => normalize(y.student) === normalize(x.student) && y.class === x.class);
    let clone = false;
    const lines = rows.slice(0, 10).map((x, i) => {
      const twins = same(x), extra = [];
      if (twins.length > 1) {
        if (x.father) extra.push('نام پدر: ' + x.father);
        if (x.studentNo) extra.push('شمارهٔ دانش‌آموزی: ' + x.studentNo);
        if (new Set(twins.map(t => (t.father || '') + '|' + (t.studentNo || ''))).size < twins.length) clone = true;
      }
      return `${fa(i + 1)}. ${x.student} — ${x.class || 'کلاس ثبت نشده'}${extra.length ? ' (' + extra.join('، ') + ')' : ''}: مانده ${money(x.remaining)}، معوق ${money(x.overdue)}`;
    });
    return [`نام واردشده ${AMBIGUOUS} (${fa(rows.length)} پرونده):`, ...lines,
      ...(rows.length > 10 ? [`و ${fa(rows.length - 10)} پروندهٔ دیگر؛ برای محدودکردن، کلاس را بنویسید.`] : []),
      ...(clone ? ['چند پرونده مشخصات یکسان دارند؛ بررسی کنید تکراری ثبت نشده باشند.'] : []),
      'برای دیدن پروندهٔ هر کدام، شمارهٔ ردیف یا کلاس را بنویسید.'].join('\n');
  }

  function namesakes(q, students) {
    const exact = exactPerson(q, students, 'student');
    return exact.length > 1 && new Set(exact.map(x => normalize(x.student))).size === 1 ? exact : [];
  }

  // Returns an answer when the question (or the reply to our list) points at one of several matching students.
  function pickStudent(question, ctx, history) {
    const students = Array.isArray(ctx.students) ? ctx.students : [];
    const q = prepQuestion(question);
    const narrow = (rows, text) => { const cf = classFilterOf(text, ctx); return cf ? rows.filter(x => cf.match(x.class || '')) : rows; };
    const group = namesakes(q, students);
    if (group.length) {
      const left = narrow(group, q);
      if (left.length === 1) return studentAnswer(left[0], q);
      if (!left.length || isStudentProfileQuestion(q)) return null;
      return studentChoices(left);
    }
    const items = Array.isArray(history) ? history : [];
    const last = items[items.length - 1];
    if (!last || last.role !== 'bot' || !String(last.text).includes(AMBIGUOUS)) return null;
    const row = q.match(/^(?:(?:شماره|ردیف|مورد|گزینه) )?(\d{1,3})$/);
    const byClass = /^(?:(?:پایه|کلاس) [^ ]+ ?){1,2}$/.test(q);
    if (!row && !byClass) return null;
    let at = -1, rows = [];
    for (let i = items.length - 2; i >= 0 && at < 0; i--) {
      if (items[i].role !== 'user') continue;
      const hq = prepQuestion(items[i].text);
      let found = namesakes(hq, students);
      if (!found.length) found = personMatches(hq, students, 'student');
      if (found.length > 1) { at = i; rows = narrow(found, hq); }
    }
    if (at < 0) return null;
    const original = prepQuestion(items[at].text);
    // Replay the class replies given since the list first appeared, so row numbers match what is on screen.
    items.slice(at + 1).filter(m => m.role === 'user').forEach(m => { const next = narrow(rows, prepQuestion(m.text)); if (next.length > 1) rows = next; });
    if (row && Number(row[1]) >= 1 && Number(row[1]) <= Math.min(rows.length, 10)) return studentAnswer(rows[Number(row[1]) - 1], original);
    const left = row ? rows.filter(x => normalize(x.class).split(' ').includes(row[1])) : narrow(rows, q);
    if (left.length === 1) return studentAnswer(left[0], original);
    return studentChoices(left.length ? left : rows);
  }

  // ===== Shareholders & profit sharing («تعریف سهامداران و تقسیم سود») =====
  const HOLDER_RE = /سهامدار|سهام دار|تقسیم سود|سود سهام|سهم از سود|سهم سود|درصد سهام|درصد سهم(?!.*بیمه)|علی الحساب|علیالحساب/;
  const holderNorm = v => normalize(v).replace(/[\-_\/\\]/g, ' ').replace(/\s+/g, ' ').trim();

  function holderMatches(q, ctx) {
    const list = ((ctx.holders && ctx.holders.list) || []);
    const has = t => t && (' ' + q + ' ').includes(' ' + t + ' ');
    const full = list.filter(h => has(holderNorm(h.name)));
    if (full.length) return full;
    return list.filter(h => has(holderNorm(h.lastName)) || has(holderNorm(h.firstName)));
  }

  function holderHowTo(q) {
    const access = 'ثبت، برداشت، ویرایش و حذف فقط با مدیر نهایی و در نسخه ویندوز انجام می‌شود؛ نسخه موبایل فقط‌خواندنی است.';
    const where = 'مسیر: «حقوق، بیمه، مالیات ← تعریف سهامداران و تقسیم سود».';
    const out = (title, lines) => ['**' + title + '**', where, ...lines].join('\n');
    if (/حذف|پاک/.test(q)) return out('حذف سهامدار', ['باکس سهامدار را باز کنید، دکمه قرمز «حذف» را بزنید و رمز عبور را وارد کنید.', 'سهامداری که برداشت ثبت‌شده دارد حذف نمی‌شود.', access]);
    if (/ویرایش|اصلاح|تغییر|عوض/.test(q)) return out('ویرایش سهامدار', ['باکس سهامدار را باز کنید، «ویرایش» را بزنید، رمز عبور را وارد کنید و نام، کد ملی یا درصد سهم را اصلاح و «ذخیره» کنید.', access]);
    if (/چاپ|پرینت|گزارش/.test(q)) return out('چاپ گزارش تقسیم سود', ['دوره را تعیین و «محاسبه» را بزنید؛ سپس دکمه «چاپ گزارش تقسیم سود» در پایین صفحه را بزنید.']);
    if (/برداشت|علی الحساب|علیالحساب/.test(q)) return out('ثبت برداشت علی‌الحساب', ['باکس «برداشت علی‌الحساب» را باز کنید، سهامدار، مبلغ (ریال)، حساب، تاریخ و در صورت نیاز توضیح را وارد و «ثبت برداشت» را بزنید.', 'موجودی حساب باید کافی باشد. مبلغ از حساب کسر و سند ثبت می‌شود و با دکمه «سند» دیده می‌شود.', access]);
    if (/هشدار|نامشخص|تعیین تکلیف|باقی مانده سهام/.test(q)) return out('سهام تعیین‌نشده', ['وقتی جمع درصد سهامداران کمتر از ۱۰۰ باشد، هشدار زرد و باکس «سهامدار نامشخص» دیده می‌شود. با ثبت سهامدار یا اصلاح درصدها آن را تکمیل کنید.', 'برای سهامدار نامشخص برداشت ثبت نمی‌شود.']);
    if (/محاسبه|فرمول|حساب میشه|حساب می شود|دوره|تاریخ|بازه/.test(q)) return out('محاسبه سود سهام', ['در باکس «دوره تقسیم سود» تاریخ شروع و پایان را وارد و «محاسبه» را بزنید.', 'سهم هر سهامدار = درآمد خالص دوره × درصد سهام. مانده قابل پرداخت = سهم از سود − جمع برداشت‌های همان دوره. مانده منفی یعنی سهامدار به مدرسه بدهکار است.']);
    if (/ثبت|اضافه|تعریف|جدید|ایجاد/.test(q)) return out('ثبت سهامدار جدید', ['باکس «سهامدار جدید» را باز کنید، نام، نام خانوادگی، کد ملی ۱۰ رقمی معتبر و درصد سهم را وارد و «ثبت سهامدار» را بزنید.', 'کد ملی تکراری و جمع سهام بیش از ۱۰۰٪ پذیرفته نمی‌شود.', access]);
    return out('تعریف سهامداران و تقسیم سود', ['باکس سبز بالا درآمد خالص دوره و نوار درصد سهامداران را نشان می‌دهد.', 'بخش‌ها: «سهامدار جدید»، «برداشت علی‌الحساب»، «دوره تقسیم سود»، باکس هر سهامدار و «چاپ گزارش تقسیم سود».', 'باکس بسته سهامدار: نام، کد ملی، درصد سهام، سهم از سود، جمع برداشت و مانده؛ باکس باز: تاریخ و مبلغ برداشت، حساب و شماره سند.', access]);
  }

  function holderAnswer(question, ctx) {
    const q = holderNorm(question);
    if (!q) return null;
    const keyword = HOLDER_RE.test(q);
    const named = holderMatches(q, ctx || {});
    // A holder's name alone counts only with a share-related word, so student/staff questions are left to their own engine.
    const byName = named.length && /سهم|سهام|برداشت/.test(q) && !/حقوق|فیش|بیمه|مالیات|شهریه|دانش آموز|قسط/.test(q);
    if (!keyword && !byName) return null;
    if (/چطور|چطوری|چگونه|چجوری|چه جوری|چه طور|نحوه|روش|کجا|آموزش|راهنما|مراحل|یاد بده|توضیح|چرا|نمیشه|نمی شود|نمی شه|چیست|چیه|یعنی چ|فرمول|رمز|می ?توانم|میتونم|چه کسی/.test(q)) return holderHowTo(q);
    const data = ctx && ctx.holders;
    if (!data) return holderHowTo(q);
    if (!data.list.length) return 'هنوز سهامداری ثبت نشده است.\n\n' + holderHowTo('ثبت');
    const rial = n => money(Math.abs(n)) + (/ریال/.test(money(0)) ? '' : ' ریال');
    const pct = n => faNum(n) + '٪';
    const head = 'دوره: ' + faNum(data.from) + ' تا ' + faNum(data.to) + ' (برای دوره دیگر، تاریخ را در «دوره تقسیم سود» تغییر دهید.)';
    const balance = h => (h.remaining < 0 ? 'بدهکار به مدرسه: ' : 'مانده قابل پرداخت: ') + rial(h.remaining);
    const row = h => '• ' + h.name + ' — ' + pct(h.pct) + ' | سهم از سود: ' + rial(h.share) + ' | جمع برداشت: ' + rial(h.drawn) + ' | ' + balance(h);
    const draw = d => '  - ' + faNum(d.date) + ': ' + rial(d.amount) + ' از «' + d.account + '»، سند ' + faNum(d.doc);
    const rows = named.length ? named : data.list;
    const out = ['**سهامداران و تقسیم سود**', head, 'درآمد خالص دوره: ' + (data.net < 0 ? 'منفی ' : '') + rial(data.net)];
    if (/کد ملی|کدملی/.test(q)) {
      if (ctx.access !== 'admin') return 'کد ملی سهامداران فقط برای مدیر نهایی نمایش داده می‌شود.';
      return ['**کد ملی سهامداران**', ...rows.map(h => '• ' + h.name + ': ' + (h.nationalId ? faNum(h.nationalId) : 'ثبت نشده'))].join('\n');
    }
    let shown = rows;
    if (/بدهکار/.test(q)) shown = rows.filter(h => h.remaining < 0);
    else if (/بیشترین|بالاترین|بزرگترین/.test(q)) shown = [...rows].sort((a, b) => b.pct - a.pct).filter((h, i, l) => h.pct === l[0].pct);
    else if (/کمترین|کوچکترین/.test(q)) shown = [...rows].sort((a, b) => a.pct - b.pct).filter((h, i, l) => h.pct === l[0].pct);
    const wantDraws = named.length || /برداشت|علی الحساب|علیالحساب|سند/.test(q);
    if (!shown.length) out.push('هیچ سهامداری به مدرسه بدهکار نیست.');
    shown.forEach(h => {
      out.push(row(h));
      if (wantDraws) out.push(...(h.draws.length ? h.draws.map(draw) : ['  - برداشتی در این دوره ثبت نشده است.']));
    });
    if (!named.length) {
      out.push('تعداد سهامداران: ' + faNum(data.list.length) + ' | سهام تعیین‌شده: ' + pct(data.assigned) + ' | جمع برداشت‌ها: ' + rial(data.list.reduce((a, h) => a + h.drawn, 0)));
      if (data.unassigned > 0) out.push('سهام تعیین‌نشده: ' + pct(data.unassigned) + ' (سهم از سود: ' + rial(data.unassignedShare) + ')');
    }
    return out.join('\n');
  }

  function analyze(question, context, history) {
    const ctx = context || {};
    const holder = holderAnswer(question, ctx);
    if (holder) return holder;
    const parts = splitRequests(question);
    if (parts.length < 2) return pickStudent(question, ctx, history) || analyzeOne(question, context, history);
    let carry = null, month = '';
    const answers = [];
    parts.slice(0, 6).forEach(part => {
      let text = part;
      const own = entityOf(part, ctx);
      const m = (normalize(part).match(MONTH_RE) || [])[0];
      if (!own && carry && normalize(part).split(' ').length <= 8) text = part + ' ' + carry.text;
      if (!m && month && !MONTH_RE.test(normalize(text)) && /هزینه|درآمد|دریافت|پرداخت|حقوق|فیش|تراکنش/.test(normalize(part))) text += ' ' + month;
      if (own) carry = own;
      if (m) month = m;
      const a = analyzeOne(text, ctx, history);
      if (a && !answers.some(x => x.a === a)) answers.push({ q: part.trim(), a });
    });
    if (answers.length <= 1) return answers.length ? answers[0].a : analyzeOne(question, context, history);
    const fa = n => String(n).replace(/\d/g, d => DIGITS[Number(d)]);
    return `پرسش شما چند بخش داشت؛ هر بخش را جداگانه پاسخ می‌دهم:\n\n` + answers.map((x, i) => `### ${fa(i + 1)}) ${x.q}\n${x.a}`).join('\n\n---\n\n');
  }

  function sanitizeCloudContext(context) {
    const c = context && typeof context === 'object' ? context : {};
    const rawSummary = c.summary && typeof c.summary === 'object' ? c.summary : {};
    const summary = {};
    SUMMARY_FIELDS.forEach(key => { summary[key] = Math.max(0, number(rawSummary[key])); });
    const cleanMap = source => {
      const out = {};
      if (!source || typeof source !== 'object' || Array.isArray(source)) return out;
      Object.entries(source).slice(0, 100).forEach(([key, value]) => { out[String(key).slice(0, 60)] = number(value); });
      return out;
    };
    const byClass = new Map();
    if (Array.isArray(c.students)) c.students.slice(0, 1000).forEach(student => {
      if (!student || typeof student !== 'object') return;
      const key = String(student.class || 'بدون کلاس').slice(0, 60);
      const item = byClass.get(key) || { studentCount: 0, assessed: 0, paid: 0, remaining: 0, overdue: 0 };
      item.studentCount++;
      item.assessed += Math.max(0, number(student.assessed));
      item.paid += Math.max(0, number(student.paid));
      item.remaining += Math.max(0, number(student.remaining));
      item.overdue += Math.max(0, number(student.overdue));
      byClass.set(key, item);
    });
    return {
      school: String(c.school || 'مدرسه').slice(0, 100),
      schoolYear: String(c.schoolYear || 'نامشخص').slice(0, 40),
      summary,
      expensesByCategory: cleanMap(c.expensesByCategory),
      expensesByMonth: cleanMap(c.expensesByMonth),
      incomeByCategory: cleanMap(c.incomeByCategory),
      incomeByMonth: cleanMap(c.incomeByMonth),
      debtByClass: [...byClass.entries()].slice(0, 100).map(([className, totals]) => ({ class: className, ...totals })),
      privacy: 'زمینهٔ ارسالی فقط آمار و مبالغ تجمیعی است؛ نام دانش‌آموزان و کارکنان، پرداخت‌های منفرد، ریزتراکنش‌ها، مشخصات حقوق فردی و اطلاعات هویتی حذف شده‌اند.'
    };
  }

  const api = { analyze, analyzeOne, insuranceAnswer, splitRequests, normalize, sanitizeCloudContext, money, percent, reportIntent, resolveClasses, periodsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.SetiaCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
