const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const slice=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,a);return html.slice(i,j)};

test('menu and page titles renamed; accounting head keeps its name',()=>{
 assert.ok(html.includes('<span class="nav-label">داشبورد</span>'));
 assert.ok(!html.includes('داشبورد مدیر'));
 assert.ok(html.includes('<span class="nav-label">حقوق، بیمه، مالیات</span>'));
 assert.ok(html.includes("PAYS='حقوق و دستمزد'"));
});
test('dashboard student cards carry the same actions as the student file',()=>{
 assert.equal((html.match(/stuCard\([a-z]+,!MOBILE_ED\)/g)||[]).length,2);
 assert.ok(!/stuCard\([a-z]+,false\)/.test(html));
 assert.equal((html.match(/stuCard\(x,true\)/g)||[]).length,1);
});
test('supplementary insurance deduction reaches the books through the insurance list',()=>{
 const ctx={};vm.createContext(ctx);
 vm.runInContext(slice('const supOf=','function listLines')+';this.f={supOf,listTotals,listAmount}',ctx);
 const slips=[{employeeInsurance:100,employerInsurance:200,unemploymentInsurance:30,deductions:[{id:'ei',value:100},{id:'supplement',value:50}]},{employeeInsurance:10,employerInsurance:20,unemploymentInsurance:3,deductions:[]}];
 assert.equal(ctx.f.listTotals('ins',slips).sup,50);
 assert.equal(ctx.f.listAmount('ins',slips),100+230+50+10+23);
});
test('payment deletion posts a reversing document before touching the file',()=>{
 const t=slice("a==='pdel'","a==='sdel'");
 assert.ok(t.includes("'pdel:'+p.id"));assert.ok(t.indexOf('jr(')<t.indexOf('i.pays=i.pays.filter'));
});
test('expense approve/edit/delete and refund are all-or-nothing',()=>{
 assert.ok(html.includes("if(!jExp(p.x,0)){toast('سند هزینه ثبت نشد؛ تأیید انجام نشد.');return}S.exp.push(p.x)"));
 assert.ok(html.includes('function expEdit(id)')&&html.includes('if(!jExp(old,0)){undo();'));
 assert.ok(html.includes("if(ox&&!jExp(ox,1))return toast("));
 const r=slice("const j0=S.jr.length;if(Object.keys(byHead)","ops.forEach(([i,x])=>i.pays.push");assert.ok(r.includes('S.jr.length=j0'));
});
test('editing an approved expense is manager-only and head rename sees cartable drafts',()=>{
 assert.ok(html.includes("'edel','eedit','cdel'"));
 assert.ok(html.includes("pendList().some(q=>q.kind==='exp'&&q.x&&q.x.head===h)"));
 assert.ok(html.includes("if(t==='e')pendList().forEach(q=>{if(q.kind==='exp'"));
});
test('payroll page: accordion handler, list panels read their own month, pr_ded guarded',()=>{
 assert.ok(html.includes("#s_pay details.pay-acc>summary"));
 assert.ok(html.includes("$('pl_y')||$('pr_y')"));
 assert.ok(!html.includes("$('pr_ded').value"));
 assert.ok(html.includes('id="pay-accordion-compact"'));
});

test('2.3.2: reminder-message click opens the file on the dashboard; no per-instalment receipt button',()=>{
 const g=slice('function goMsg(key)','document.addEventListener(\'click\',e=>{if(!navByMsg');
 assert.ok(g.includes('dashSel=m.sid')&&g.includes("[data-tb=dash]"));assert.ok(!g.includes("[data-tb=stu]"));
 const il=slice('function insList(s,acts)','function stuCard(s,acts)');assert.ok(!il.includes('data-a="rcp"'));
});
test('2.3.2: reports title carries the report name; payroll lists are one-line rows with a viewer',()=>{
 assert.ok(html.includes('const RTT=()=>'));assert.ok(!html.includes("TT('گزارش‌ها')"));
 assert.ok(html.includes('data-a="plview"')&&html.includes('function viewPayList(id)'));
 assert.ok(html.includes('مشاهده لیست</button>')&&html.includes('مشاهده و چاپ فیش</button>'));
});
test('2.3.2: manager can edit a cartable document; normal users cannot',()=>{
 assert.ok(html.includes('id="ced"')&&html.includes('function cartEdit(id)')&&html.includes("ce.onclick=()=>{o.remove();pwGate("));
 assert.ok(html.includes("'cartdel','cartedit'].includes(b.dataset.a)"));
});
test('2.3.2: UI stylesheet — left scrollbars, halved gap, rectangular buttons, LED menu, tab colours',()=>{
 const css=slice('<style id="v232-ui">','</style>');
 for(const k of ['html[data-shell="desktop"]','margin-right:236px','@keyframes ledGlow','.sgm .g.on','button[data-a="radd"]','button[data-a="eadd"]','.btn-cancel','[data-a$="del"]','#payGroup>summary'])assert.ok(css.includes(k),k);
 assert.ok(!css.includes('.global-exit button{'));
 assert.ok((html.match(/class="hxg btn-cancel"/g)||[]).length>=18);
});
test('2.3.2: version bumped and Windows start-up avoids proxy auto-detection',()=>{
 const pkg=JSON.parse(fs.readFileSync(__dirname+'/../package.json','utf8'));assert.equal(pkg.version,'2.4.3');
 assert.ok(html.includes("APP_VER='2.4.3'"));
 const em=fs.readFileSync(__dirname+'/../electron-main.cjs','utf8');
 assert.ok(em.includes("appendSwitch('no-proxy-server')")&&em.includes('در حال آماده‌سازی'));
 assert.ok(em.indexOf('BrowserWindow({width')<em.indexOf('waitForServer(`http'));
});
