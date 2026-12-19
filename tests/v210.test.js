const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Setia = require('../setia-core.js');
const Guide = require('../setia-guide.js');
const ctx = require('./fixtures/school-context-v210.js');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const ask = (q, c) => Setia.analyze(q, c || ctx, []);
const html = read('index.html');

// ---------- information engine (answers must come from the stored data) ----------
test('payslip of a named employee for a named month is read from the stored slip', () => {
  const a = ask('فیش حقوقی آذرماه مریم حسینی');
  assert.match(a, /فیش حقوقی مریم حسینی — آذر ۱۴۰۵/);
  assert.match(a, /خالص قابل پرداخت: ۸۹,۰۰۰,۰۰۰ ریال/);
  assert.match(a, /جمع ناخالص: ۹۷,۰۰۰,۰۰۰ ریال/);
  assert.match(a, /مالیات: ۲,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('حقوق آبان احمد کریمی'), /برای احمد کریمی در این ماه فیش حقوقی ثبت نشده است. ماه‌های دارای فیش: آذر/);
  assert.match(ask('فیش آذر مریم'), /۸۹,۰۰۰,۰۰۰/);
});

test('employee personal and job information; identity fields only for managers', () => {
  const a = ask('اطلاعات شخصی و شغلی مریم حسینی');
  assert.match(a, /سمت: معلم/); assert.match(a, /تاریخ شروع به کار: 1398\/07\/01/); assert.match(a, /نام پدر: حسن/); assert.match(a, /کد ملی: 0012345678/);
  assert.equal(ask('تلفن مریم حسینی چنده'), 'تلفن مریم حسینی: 09121112233');
  const user = { ...ctx, access: 'user' };
  const b = ask('کد ملی مریم حسینی', user);
  assert.doesNotMatch(b, /0012345678/); assert.match(b, /فقط برای مدیر/);
  assert.doesNotMatch(ask('اطلاعات مریم حسینی', user), /09121112233|0012345678|IR0000/);
});

test('classes: total count, students of one class, grade with several classes, deleted students', () => {
  assert.match(ask('تعداد کل کلاس‌ها'), /تعداد کل کلاس‌ها: ۳/);
  const l = ask('فهرست دانش‌آموزان کلاس اول');
  assert.match(l, /علی رضایی/); assert.match(l, /نرگس نوری/); assert.doesNotMatch(l, /پارسا جعفری/);
  const one = ask('لیست دانش آموزان کلاس دوم');
  assert.match(one, /پارسا جعفری/); assert.doesNotMatch(one, /علی رضایی/);
  const del = ask('فهرست دانش‌آموزان حذف‌شده');
  assert.match(del, /امیر تهرانی/); assert.match(del, /۱ نفر/);
  assert.match(ask('تراکنش های حذف شده'), /سرویس/);
});

test('financial questions: month totals, current month, account balance, head report, class tuition, combined sums', () => {
  const aban = ask('جمع هزینه‌های آبان');
  assert.match(aban, /هزینه‌های آبان ۱۴۰۵:\*\* ۳۹,۵۰۰,۰۰۰ ریال/);
  assert.match(ask('جمع هزینه‌های ماه جاری'), /آذر ۱۴۰۵:\*\* ۶,۵۰۰,۰۰۰ ریال/);
  assert.match(ask('مجموع هزینه آبان و آذر'), /جمع کل بازه‌ها: ۴۶,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('موجودی بانک ملی'), /موجودی فعلی: ۲۵۰,۰۰۰,۰۰۰ ریال/);
  assert.doesNotMatch(ask('موجودی بانک ملی'), /سامان/.test('x') ? /x^/ : /بانک سامان: /);
  assert.match(ask('گزارش سرفصل برق'), /هزینه‌ها: ۹,۰۰۰,۰۰۰ ریال در ۲ مورد/);
  const t = ask('گزارش شهریه کلاس اول');
  assert.match(t, /جمع:\*\* ۶ دانش‌آموز \| مطالبه ۲۰۰,۰۰۰,۰۰۰ ریال \| دریافتی ۱۱۰,۰۰۰,۰۰۰ ریال \| مانده ۹۰,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('جمع بدهی کلاس اول و دوم'), /مانده ۱۷۰,۰۰۰,۰۰۰ ریال/);
  assert.match(ask('دریافتی آبان منهای هزینه آبان'), /دریافتی منهای هزینه: ۱۰,۵۰۰,۰۰۰ ریال/);
});

test('nothing is invented: empty or unknown data is stated plainly', () => {
  const empty = { ...ctx, payroll: [], deletedStudents: [], expenses: [], students: [] };
  assert.match(ask('تاکنون دانش آموز حذف شده', empty), /حذف نشده/);
  assert.match(ask('جمع هزینه‌های آبان', empty), /هزینه‌ای ثبت نشده/);
  assert.doesNotMatch(ask('فیش آذر مریم حسینی', empty), /۸۹/);
});

test('questions that are not data questions are never answered with numbers', () => {
  assert.doesNotMatch(ask('چطور پشتیبان بگیرم؟'), /ریال/);
  assert.doesNotMatch(ask('نحوه بازیابی اطلاعات'), /ریال/);
});

// ---------- guide engine ----------
test('guide engine understands colloquial how-to questions', () => {
  const g = (q, re) => assert.match(ask(q), re, q);
  g('چطور پشتیبان بگیرم؟', /تهیه نسخه پشتیبان/);
  g('بکاپ رو چجوری بگیرم', /تهیه نسخه پشتیبان/);
  g('نحوه بازیابی اطلاعات', /بازیابی از فایل پشتیبان/);
  g('برنامه رو چجوری خام کنم', /پاک کردن همه اطلاعات/);
  g('چطور فعالسازی کنم', /شناسه سخت‌افزاری/);
  g('شماره پشتیبان چنده', /09361239027/);
  g('میکروفون کار نمیکنه', /میکروفون/);
  g('چطور فیش حقوقی ثبت کنم', /کارتابل مدیریت هزینه‌ها/);
  g('چطوری قسط از دانش آموز بگیرم', /دریافت اقساط/);
  g('چطور گزارش بگیرم', /نوع گزارش/);
  g('چطور دانش آموز جدید ثبت کنم', /افزودن دانش‌آموز/);
  g('رمزم رو فراموش کردم', /پشتیبان/);
  g('چرا تو گوشی نمیشه ثبت کرد', /فقط‌خواندنی/);
  assert.ok(Guide.topics().length >= 20);
});

test('how-to questions about reports do not open a report page, specific data questions are answered in chat', () => {
  assert.equal(Setia.reportIntent('چطور گزارش بدهکاران بگیرم', ctx), null);
  assert.equal(Setia.reportIntent('فهرست دانش‌آموزان کلاس اول', ctx), null);
  assert.equal(Setia.reportIntent('جمع هزینه‌های آبان گزارش', ctx), null);
  assert.equal(Setia.reportIntent('فهرست دانش‌آموزان حذف‌شده', ctx), null);
  assert.equal(Setia.reportIntent('گزارش کل بدهکاران', ctx).id, 'db');
  assert.equal(Setia.reportIntent('لیست بیمه').id, 'bi');
});

test('the engines work with no network: no fetch/XHR/require of network modules', () => {
  ['setia-core.js', 'setia-guide.js'].forEach(f => {
    const s = read(f);
    assert.doesNotMatch(s, /\bfetch\s*\(|XMLHttpRequest|WebSocket|require\(['"](?:http|https|net)['"]\)/, f);
  });
  const ask = html.slice(html.indexOf('async function setiaAsk'), html.indexOf('function rSetia'));
  assert.doesNotMatch(ask, /fetch\(|\/api\/setia/);
  assert.match(ask, /setiaOfflineAnswer\(v,context\)/);
});

// ---------- UI / platform requirements ----------
test('microphone: native Android plugin, browser fallbacks, keyboard voice typing fallback', () => {
  assert.match(html, /SchoolyarSpeech/);
  assert.match(html, /function setiaMicFallback/);
  assert.match(html, /processLocally/);
  const java = read('android/app/src/main/java/ir/schoolyar/setia/SpeechPlugin.java');
  assert.match(java, /@CapacitorPlugin\(\s*name = "SchoolyarSpeech"/); assert.match(java, /EXTRA_PREFER_OFFLINE/); assert.match(java, /RECORD_AUDIO/);
  assert.match(read('android/app/src/main/java/ir/schoolyar/setia/MainActivity.java'), /registerPlugin\(SpeechPlugin\.class\)/);
  const mf = read('android/app/src/main/AndroidManifest.xml');
  assert.match(mf, /android\.permission\.RECORD_AUDIO/); assert.match(mf, /android\.speech\.RecognitionService/);
});

test('messages menu: selected state, empty-state message, turquoise LED glow, capsule buttons', () => {
  assert.match(html, /در حال حاضر پیام جدیدی ندارید/);
  assert.match(html, /function envMark/);
  assert.match(html, /querySelectorAll\('\.bn button\[data-tb\]'\)\.forEach\(b=>b\.classList\.toggle\('on'/);
  const css = html.slice(html.indexOf('<style id="v210-polish">'));
  assert.match(css, /--led:#19d3b4/); assert.match(css, /box-shadow:0 0 0 1px[^;]*0 0 20px 5px/); assert.match(css, /#env\.on/);
  assert.match(css, /border-radius:999px!important/);
  assert.doesNotMatch(css, /#e53935/);
  assert.doesNotMatch(css, /\bred\b/i);
});

test('insurance report keeps the report-type selector on every report page', () => {
  assert.match(html, /RT==='bi'\)\{el\.innerHTML='<div class="noprint">'\+RTT\(\)\+tabs\+'<\/div>'/);
});

test('web: repository root works on phones (runtime edition detection) and the GitHub web build is gone', () => {
  assert.match(html, /phoneBrowser/);
  assert.match(html, /window\.SCHOOLYAR_EDITION = "mobile"/);
  const wf = read('.github/workflows/build.yml');
  assert.doesNotMatch(wf, /^\s+web:/m); assert.doesNotMatch(wf, /dist\/web|build:web|Schoolyar-Web/);
  assert.equal(JSON.parse(read('package.json')).scripts['build:web'], undefined);
});

test('windows starts maximised with the title bar (control box) always visible; F11 never hides it', () => {
  const m = read('electron-main.cjs');
  assert.match(m, /fullscreen:false/); assert.doesNotMatch(m, /fullscreen:true/); assert.match(m, /win\.maximize\(\)/); assert.match(m, /enter-full-screen/);
  assert.doesNotMatch(m, /setFullScreen\(!win\.isFullScreen\(\)\)/);
});

test('the guide engine is shipped to every target', () => {
  assert.match(read('prepare-mobile.cjs'), /setia-guide\.js/); assert.match(read('sw.js'), /setia-guide\.js/); assert.match(read('electron-builder.yml'), /setia-guide\.js/);
  assert.match(html, /<script src="setia-guide\.js"><\/script><script src="setia-core\.js">/);
  assert.ok(fs.existsSync(path.join(root, 'www', 'setia-guide.js')));
});

// ---------- 2.2.0 feedback round ----------
test('2.2.0: license/trial dates shown in Jalali', () => {
  assert.match(html, /function isoToJalali/); assert.match(html, /function msToJalali/);
  assert.match(html, /'مجوز فعال تا '\+isoToJalali\(payload\.to\)/);
  assert.doesNotMatch(html, /toLocaleString\('fa-IR'\)\)?;else el\.textContent='مجوز فعال وجود ندارد/);
});
test('2.2.0: A5 prints start near the top; every preview can save a PDF', () => {
  assert.match(html, /size==='A5'\?'4mm 12mm 12mm'/); assert.match(html, /\.plogo\{position:absolute;top:0;right:0/);
  assert.match(html, /id="ppdf">ذخیره PDF/);
  assert.match(read('electron-main.cjs'), /schoolyar:save-pdf/); assert.match(read('electron-main.cjs'), /printToPDF/);
  assert.match(read('electron-preload.cjs'), /savePdf/);
});
test('2.2.0: messages menu is exclusive; tab colours; assistant clear button; short school name; cartable document view', () => {
  assert.match(html, /navs\(\)\.forEach\(x=>x\.classList\.remove\('on'\)\)/);
  assert.match(html, /\.pay-tabs button\.on/); assert.match(html, /#t_tx \.sgm button\.g/);
  assert.match(html, /id="setia-clear"/); assert.match(html, /setiaHistory=\[\];rSetia\(\)/);
  assert.match(html, /function shortSchool/); assert.match(html, /MOBILE_ED\?shortSchool\(sn\)/);
  assert.match(html, /data-a="cartview"/); assert.match(html, /function cartView/);
  assert.doesNotMatch(/RO_BLOCK=new Set\(\[[^\]]*'cartview'/.source, /x^/);
});
test('2.2.0: phone report selector has every report the assistant can open', () => {
  const rept = html.slice(html.indexOf('REPT=[['), html.indexOf("if(mobRep&&!REPT.some"));
  ['a', 'm', 'db', 'od', 'e', 'p', 'bi', 'sl', 'st', 'h', 'dx', 'j'].forEach(id => assert.ok(rept.includes("['" + id + "',"), id));
  assert.equal(Setia.reportIntent('فهرست کارکنان').id, 'st');
  assert.equal(Setia.reportIntent('گزارش اقساط معوق').id, 'od');
  assert.equal(Setia.reportIntent('فهرست دانش‌آموزان').id, 'sl');
});
