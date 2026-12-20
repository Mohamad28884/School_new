const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const AC=require('../accounting-core.js'),AX=require('../accounting-ext.js');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return html.slice(i,j)};

function app(){
  const S={jr:[],accounts:[{id:'cash',name:'صندوق',type:'cash',active:true},{id:'bank',name:'بانک',type:'bank',active:true},{id:'m1',name:'ملت',type:'bank',active:true},{id:'c2',name:'صندوق دوم',type:'cash',active:true}],heads:{i:['شهریه'],e:['اجاره']},students:[{id:'s1',name:'علی'}],fees:[],staff:[],pend:[],codes:{},payroll:[],delStu:[],periods:[],accTree:[]};
  const ctx={window:{AccountingCore:AC,AccountingExt:AX},S,console,
    uid:(()=>{let n=0;return()=>'u'+(++n)})(),todayJ:()=>[1405,8,10],ds:j=>j[0]+'/'+String(j[1]).padStart(2,'0')+'/'+String(j[2]).padStart(2,'0'),
    toast:m=>{ctx.toasts.push(m)},toasts:[],fa:x=>String(x),fd:x=>String(x),money:x=>String(x),esc:x=>String(x),en:x=>String(x),
    HX:{cur:()=>({name:'مدیر'}),isAdmin:()=>true},MOBILE_ED:false,confirm:()=>true,prompt:()=>'',PAYS:'حقوق و دستمزد',pendList:()=>S.pend,stu:id=>S.students.find(x=>x.id===id),stf:()=>null,save(){},rRep(){},
    num:v=>Number(String(v).replace(/\D/g,''))||0};
  vm.createContext(ctx);
  vm.runInContext(slice('function accountKey(id)','function accountForm(')+slice('const AC=window.AccountingCore,FIXA','function accHtml')+';this.api={jr,jVoid,jExp,jPay,jRefund,docType,ensurePeriods,migrateAccCodes,closePeriod,reopenPeriod,acctWarnings,accInfo,jAccs,fileRows,voidable,accountBalance}',ctx);
  return {S,ctx,api:ctx.api};
}

test('fresh state: periods are created, codes follow the four-level scheme',()=>{
  const {S,api}=app();api.ensurePeriods();assert.equal(S.periods.length,1);assert.equal(S.periods[0].st,'open');
  assert.equal(api.accInfo('cash')[0],'1101');assert.equal(api.accInfo('bank')[0],'110201');
  assert.equal(api.accInfo('a:m1')[0],'110202');assert.equal(api.accInfo('a:c2')[0],'110301');
  assert.equal(api.accInfo('i:شهریه')[0],'4101');assert.equal(api.accInfo('surplus')[0],'3102');
});
test('legacy account codes (1103…) are moved to 1102NN / 1103NN once; entries keep their keys',()=>{
  const {S,api}=app();S.codes={'a:m1':'1103','a:c2':'1104'};api.migrateAccCodes();
  assert.equal(S.codesV,2);assert.match(S.codes['a:m1'],/^1102\d\d$/);assert.match(S.codes['a:c2'],/^1103\d\d$/);
});
test('period control: documents only in an open period; closing zeroes income/expense into 3102; reopening reverses',()=>{
  const {S,api,ctx}=app();api.ensurePeriods();
  assert.ok(api.jr('1405/02/01','افتتاح',[['cash',1000,0],['eq',0,1000]],'','account-open:cash'));
  const r=api.jPay('علی','شهریه',500,'cash','1405/03/01','s1','rcpt:1');assert.ok(r);
  assert.ok(api.jExp({id:'e1',head:'اجاره',a:200,d:'1405/04/01',account:'cash'},0));
  assert.equal(api.jr('1300/01/01','بیرون',[['cash',1,0],['eq',0,1]]),0);assert.match(ctx.toasts.pop(),/دوره/);
  const p=S.periods[0];api.closePeriod(p.id);assert.equal(p.st,'closed');
  const cl=S.jr.find(e=>e.cl);assert.ok(cl);assert.equal(api.docType(cl),'اختتامیه');
  assert.equal(api.jr('1405/05/01','پس از بستن',[['cash',1,0],['eq',0,1]]),0);
  const bs=AX.balanceSheet(S.jr,k=>api.accInfo(k),'');assert.ok(bs.balanced);assert.equal(bs.currentResult,0);
  assert.equal(S.jr.filter(e=>e.l.some(z=>z[0]==='surplus'&&z[2]===300)).length,1);
  api.reopenPeriod(p.id);assert.equal(p.st,'open');assert.equal(cl.st,'void');assert.ok(S.jr.some(e=>e.rev===cl.no));
  assert.equal(AX.incomeStatement(S.jr,k=>api.accInfo(k),{}).surplus,300);
});
test('void: transfers can be voided by a manager; expense reversal links both documents; operation docs are guarded',()=>{
  const {S,api}=app();api.ensurePeriods();
  api.jr('1405/02/01','افتتاح',[['cash',1000,0],['eq',0,1000]],'','account-open:cash');
  const t=api.jr('1405/03/01','انتقال',[['bank',100,0],['cash',0,100]],'','transfer:x1');
  const e=S.jr.find(x=>x.no===t);assert.equal(api.docType(e),'انتقال بین حساب‌ها');assert.ok(api.voidable(e));
  const v=api.jVoid(t,'اشتباه');assert.ok(v);assert.equal(e.st,'void');assert.equal(e.vb,v);assert.equal(api.accountBalance('cash'),1000);assert.equal(api.jVoid(t,'دوباره'),0);
  const x={id:'e9',head:'اجاره',a:50,d:'1405/03/02',account:'cash'};const n1=api.jExp(x,0),n2=api.jExp(x,1);
  const o=S.jr.find(z=>z.no===n1),rv=S.jr.find(z=>z.no===n2);assert.equal(o.st,'void');assert.equal(rv.rev,o.no);assert.equal(api.docType(rv),'اصلاحی');
  const rn=api.jPay('علی','شهریه',10,'cash','1405/03/03','s1','rcpt:z'),rc=S.jr.find(z=>z.no===rn);assert.ok(!api.voidable(rc));
});
test('reconciliation: files vs books; mismatch is reported with the student',()=>{
  const {S,api}=app();api.ensurePeriods();
  S.fees=[{id:'f1',sid:'s1',head:'شهریه',k:'t',p:[{a:500,pays:[{id:'p1',a:500,account:'cash'}]}]}];
  api.jPay('علی','شهریه',500,'cash','1405/03/01','s1','rcpt:p1');
  assert.equal(api.acctWarnings().filter(w=>w.lvl==='err').length,0);
  S.fees[0].p[0].pays.push({id:'p2',a:100,account:'cash'});
  const w=api.acctWarnings().find(x=>/مغایرت/.test(x.txt));assert.ok(w);assert.equal(w.rows[0].diff,100);
});
test('source wiring: withdrawal, batch cancel, import date column, reports, banner',()=>{
  assert.ok(html.includes("return{tot,paid,rem:wd?0:tot-paid,od:wd?0:od,cr,dorm:wd?tot-paid:0,wd}"));
  assert.ok(html.includes("a==='wdraw'")&&html.includes('function wdDlg(id)')&&html.includes('function cancelImportBatch(id)'));
  assert.ok(html.includes("['rdate','تاریخ دریافت پیش‌پرداخت (اختیاری)'")&&html.includes('je.bt=batch'));
  for(const k of ['bal','cf','inc','exj','cmt','warn'])assert.ok(html.includes("data-id=\""+k+"\""),k);
  assert.ok(html.includes('function acctWarnings()')&&html.includes("const acctBanner=()=>"));
  assert.ok(html.includes("'transfer:'+tid")&&html.includes('function accountTransfer(){const tid=uid()'));
  const em=fs.readFileSync(path.join(__dirname,'../accounting-ext.js'),'utf8');assert.ok(em.includes('closingLines'));
});

test('doc 2: password gates, one Excel button, insurance print report, compact dashboard markup',()=>{
 for(const k of ["pwGate('برای حذف هزینه","pwGate('برای ویرایش هزینه","pwGate('برای حذف پرداخت","pwGate('برای حذف از کارتابل","HX.confirmPw('برای حذف کارمند"])assert.ok(html.includes(k),k);
 assert.ok(!html.includes('data-a="lpdf"')&&!html.includes('data-a="gtax"')&&!html.includes('چاپ / ذخیره PDF</button><button'));
 assert.ok(html.includes('<button class="hxb" data-a="xls">خروجی Excel</button>'));
 assert.ok(!html.includes('function insReportHtml')&&!html.includes('id="plp"')&&!html.includes('function slipEdit')&&!html.includes('data-a="payroll-edit"'));
 assert.ok(html.includes("GY=z0.y;GM=z0.m;RT='bi'"));
 assert.ok(html.includes('class="sr1 sk-title-row"')&&html.includes('class="sr2"')&&html.includes('class="cr2"'));
 assert.ok(html.includes('فهرست دانش‌آموزان\'')&&!html.includes('مشاهده دانش‌آموزان کلاس'));
 assert.ok(!html.includes('id="audGroup"')&&!html.includes('aud-group'));
 const css=slice('<style id="v240-dashboard-buttons">','</style>');for(const k of ['.kp>div','.sk-brief .sr1','btn-cancel','radd','eadd','#46e0c4'])assert.ok(css.includes(k),k);
});

test('fix round: modal buttons use onclick, one-line report title, Android zoom, equal tabs, cartable colours',()=>{
 assert.ok(html.includes("dl.onclick=()=>{o.remove();tnDelete(old.id)}")&&html.includes('function tnDelete(id)'));
 assert.ok(html.includes('style.zoom=z*(MOBILE_ED?.92:1)'));
 const css=slice('<style id="v241-fixes">','</style>');
 for(const k of ['.sgm{','grid-template-columns:1fr 1fr!important','[data-a="cartview"]','[data-a="cartok"]','.pay-wide','flex-wrap:nowrap!important','@media (max-width:640px)','#fffbf0'])assert.ok(css.includes(k),k);
 assert.ok(html.includes("'<div class=\"pay-wide\">'+fld('تاریخ پرداخت',dateHTML('pr_pd'))"));
});

test('2.4.2: colours use id-level specificity; group batch cancel is reachable and works for old batches',()=>{
 const css=slice('<style id="v241b">','</style>');
 for(const k of ['#t_dash .kp>div','#t_tx .sgm>button.g','#t_tx .sgm>button.r.on','.sk .sk-acts .msb','#46e0c4'])assert.ok(css.includes(k),k);
 assert.ok(html.includes('data-a="impbatches"')&&html.includes('function impBatchesDlg()')&&html.includes('function backfillImpBatches()'));
 assert.ok(html.includes("bn.onclick=()=>{o.remove();cancelImportBatch(bn.dataset.id)}"));
 assert.ok(html.includes("migrateAccCodes();backfillImpBatches()"));
});

test('insurance «مشاهده لیست» opens the reports tab (data-tb=reports), never the assistant tab (rep)',()=>{
 assert.ok(html.includes("GY=z0.y;GM=z0.m;RT='bi';const nb=document.querySelector('[data-tb=reports]')"));
 assert.ok(!html.includes('[data-tb=rep]'));
 assert.ok(/data-tb="rep"[^>]*>.{0,400}?دستیار هوشمند/s.test(html)&&/data-tb="reports"[^>]*>.{0,400}?گزارشات/s.test(html));
});


test('2.6.0 colours: green register/save, teal-blue edit/view/file, red delete, cream cancel/close, teal main menu without glow',()=>{
 const css=slice('<style id="v260-buttons">','</style>');
 for(const k of ['linear-gradient(100deg,#34D399,#047857)','linear-gradient(100deg,#06B6D4,#0284C7)','linear-gradient(100deg,#FB7185,#BE123C)','linear-gradient(100deg,#FFFDF5,#F3EBDD)','linear-gradient(100deg,#2DD4BF,#0F766E)','[data-a="staffpick"]','[data-a="payroll-print"]','[data-a="dclear"]','.hxg:not(.btn-del)','.sk .sk-acts .msb','[data-a="pfile"]','mask:var(--ic)'])assert.ok(css.includes(k),k);
 const nav=css.slice(css.indexOf('.bn button[data-tb].on'),css.indexOf('/* nav labels'));
 assert.ok(nav.includes('box-shadow:none!important')&&nav.includes('animation:none!important')&&nav.includes('border:none!important'));
 for(const old of ['v244-school-button','v250-actions'])assert.ok(!html.includes('id="'+old+'"'),old);
});
test('2.6.0 layout: cancel longer than save in forms, staff row action at the end, nav labels never wrap, mobile selector full width',()=>{
 const css=slice('<style id="v260-buttons">','</style>');
 for(const k of ['.fm-modal .fm-foot #mno','.fm-modal .fm-foot #mok','.staff-edit-actions button{flex:1 1 0','height:40px','td.td-act','white-space:nowrap!important','.rep-type-sel select{display:block;width:100%'])assert.ok(css.includes(k),k);assert.ok(!css.includes('flex:3 1 0'));
 assert.ok(html.includes('<td class="td-act"><button class="msb" data-a="staffpick"'));
});
test('2.6.0 names and roles: «کارتابل مدیریت هزینه‌ها», hidden controls for normal users, merged leave/delete dialog',()=>{
 assert.ok(!html.includes('کارتابل هزینه‌ها')&&html.includes('<span class="nav-label">کارتابل مدیریت هزینه‌ها</span>'));
 assert.ok(html.includes("document.body.classList.toggle('role-user',!HX.isAdmin())")&&html.includes('body.role-user :is([data-a="pdel"]'));
 assert.ok(html.includes('function leaveDlg(id)')&&html.includes('function delStudent(id)')&&html.includes('data-a="sleave"'));
 assert.ok(!html.includes('data-a="wdraw" data-id="\'+s.id'));
 assert.ok(html.includes("'نوع گزارش')+'</span></div>'")||html.includes("'نوع گزارش'):"));
});
test('assistant analyses the whole question: several requests are answered one by one, a short follow-on inherits the person',()=>{
 const SetiaCore=require('../setia-core.js');
 const ctx={school:'م',summary:{studentCount:2,classCount:1,staffCount:0,activeStaffCount:0,totalAssessed:1500000,totalCollected:500000,totalOutstanding:1000000,totalOverdue:300000,totalExpenses:0},students:[{student:'علی رضایی',class:'اول الف',assessed:1000000,paid:200000,remaining:800000,overdue:300000},{student:'سارا کریمی',class:'اول الف',assessed:500000,paid:300000,remaining:200000,overdue:0}],classes:[{name:'اول الف',grade:'اول',studentCount:2}],expenses:[],payments:[],staff:[]};
 assert.equal(SetiaCore.splitRequests('مانده علی رضایی چقدر است و اقساط معوقش کدام‌اند؟ بدهی کلاس اول الف هم بگو').length,3);
 assert.equal(SetiaCore.splitRequests('بدهی کلاس اول الف').length,1);
 const a=SetiaCore.analyze('مانده علی رضایی چقدر است و اقساط معوقش کدام‌اند؟ بدهی کلاس اول الف هم بگو',ctx);
 assert.match(a,/پرسش شما چند بخش داشت/);assert.match(a,/### ۱\)/);assert.match(a,/### ۲\)[\s\S]*علی رضایی/);assert.match(a,/### ۳\)[\s\S]*کلاس: اول الف/);
 assert.equal(SetiaCore.analyze('بدهی کلاس اول الف',ctx),SetiaCore.analyzeOne('بدهی کلاس اول الف',ctx));
});

test('2.6.2: transaction tabs use the main-menu teal; «ثبت مطالبه» green, «ثبت هزینه» red',()=>{
 const css=slice('<style id="v262-tabs-submit">','</style>');
 for(const k of ['#t_tx .sgm>button.g.on','linear-gradient(100deg,#2DD4BF,#0F766E)','button[data-a="radd"]','linear-gradient(100deg,#34D399,#047857)','button[data-a="eadd"]','linear-gradient(100deg,#FB7185,#BE123C)'])assert.ok(css.includes(k),k);
 assert.ok(html.includes('data-a="radd"')&&html.includes('data-a="eadd"'));
});

test('manual-document expenses appear in the expense report and totals; void ones count as zero',()=>{
  const {S,api,ctx}=app();api.ensurePeriods();
  api.jr('1405/02/01','افتتاح',[['cash',1000,0],['eq',0,1000]],'','account-open:cash');
  const n=api.jr('1405/03/01','سند دستی — کارمزد بانک',[['e:اجاره',80,0],['cash',0,80]],'','manual:t1',{ty:'دستی'});
  assert.ok(n);
  vm.runInContext(slice('function manualExpRows(){','function managerReport')+';this.mex=manualExpRows',ctx);
  const rows=ctx.mex();assert.equal(rows.length,1);assert.equal(rows[0].a,80);assert.equal(rows[0].head,'اجاره');assert.match(rows[0].n,/سند دستی/);
  api.jVoid(n,'اشتباه');assert.equal(ctx.mex().length,0);
  assert.ok(html.includes('.concat(manualExpRows()).concat((S.payroll||[])')&&html.includes('+manualExpRows().reduce((a,x)=>a+x.a,0)+payroll.reduce('));
});
test('2.7.0 account-creation form: compact two-pane layout keeps every field id and the 3 stages',()=>{
  const reg=slice('function register(done){','function login(done){');
  for(const id of ['hxsc','hxph','hxf','hxn','hxm','hxe','hx1','hx2','hxmsg','hxgo'])assert.equal((reg.match(new RegExp('id=\\\\"'+id+'\\\\"','g'))||[]).length,1,id);
  for(const v of ['p','m1','m2'])assert.ok(reg.includes('type=\\"checkbox\\" value=\\"'+v+'\\"'),v);
  assert.ok(reg.includes('class=\\"hxc regcard\\"')&&reg.includes('class=\\"regside\\"')&&reg.includes('class=\\"rgrid\\"')&&reg.includes("'+PWA+'"));
  const css=slice('<style id="v270-register">','</style>');
  for(const k of ['.rgrid{display:grid;grid-template-columns:1fr 1fr','.regside','@media (max-width:760px)','grid-template-columns:minmax(250px,320px) 1fr'])assert.ok(css.includes(k),k);
});

test('2.7.1 account-creation form: slogan, ordered feature list, phone before email with captions under icons, no footer/sub lines, teal register button, spectrum page',()=>{
  const reg=slice('function register(done){','function login(done){');
  assert.ok(reg.includes('حساب دقیق و مدیریت آسان')&&!reg.includes('چند اطلاعات ساده')&&!reg.includes('فراموش کردید')&&!reg.includes('regfoot')&&!reg.includes('<h2>مدرسه‌یار'));
  const feats=[...reg.matchAll(/<li><i>.*?<\/i><b>(.*?)<\/b><\/li>/g)].map(m=>m[1]);
  assert.deepEqual(feats.slice(0,6),['حسابداری بر پایه اصول درست','شهریه و اقساط دانش‌آموزان','وارد کردن گروهی اطلاعات دانش‌آموزان از فایل اکسل به همراه شهریه','صدور هشدار برای اقساط معوق','ارسال پیام به والدین','دستیار هوشمند']);
  assert.ok(reg.indexOf('a-phone')<reg.indexOf('a-email')&&reg.includes('rcapbox')&&reg.includes('<em>شماره همراه</em>')&&reg.includes('<em>ایمیل</em>'));
  const css=slice('<style id="v270-register">','</style>');
  for(const k of ['"name photo" "pw1 photo" "pw2 photo" "phone email"','linear-gradient(100deg,#2DD4BF,#0F766E)','linear-gradient(100deg,#0EA5E9 0%,#2DD4BF 28%,#34D399 52%,#A3E635 76%,#FACC15 100%)','padding:4px 10px!important','.hxo.hxreg:before','.hxo.hxreg:after'])assert.ok(css.includes(k),k);
});
