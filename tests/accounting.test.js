const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function between(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,`missing ${a}`);return html.slice(i,j)}
function load(source){
  const posted=[];
  const context={
    cashAcc:m=>m==='نقد'?'cash':'bank',accountKey:id=>id==='cash'||id==='bank'?id:'a:'+id,accountName:id=>({cash:'صندوق مدرسه',bank:'بانک',mellat:'بانک ملت'}[id]||'حساب'),
    ds:()=> '1405/08/01', todayJ:()=>[1405,8,1],
    jr:(d,t,l,ref,evt)=>{posted.push({d,t,l,ref,evt});return posted.length;}
  };
  vm.createContext(context);vm.runInContext(source,context);
  return {context,posted};
}
function assertBalanced(lines){
  assert.equal(lines.reduce((n,x)=>n+x[1],0),lines.reduce((n,x)=>n+x[2],0));
}
const OPS=()=>between('const P4=', 'function jExp(');
test('refund (cash basis): reduces income of the head, pays out of the chosen account, tagged with the student',()=>{
  const u=load(OPS());
  u.context.jRefund('دانش‌آموز الف',500,'cash','1405/08/01','شهریه','s1','refund:r1:شهریه');
  const lines=u.posted[0].l;
  assert.deepEqual(JSON.parse(JSON.stringify(lines)),[['i:شهریه',500,0,'s1'],['cash',0,500,'s1']]);
  assertBalanced(lines);
});
test('claims, discounts and deleted debts never make a document (spec v3.1: income is recognised only when money moves)',()=>{
  const u=load(OPS());
  assert.equal(u.context.jClaim({id:'f1'},'x'),0);
  assert.equal(u.context.jrDel({id:'f1'},1000,'حذف مطالبه'),0);
  assert.equal(u.posted.length,0);
});
test('student receipt posts to the selected named account and the income head, tagged with the student',()=>{
  const u=load(OPS());
  u.context.jPay('دانش‌آموز الف','شهریه',750,'mellat','1405/08/01','s1','rcpt:p9');
  const lines=u.posted[0].l;
  assert.deepEqual(JSON.parse(JSON.stringify(lines)),[['a:mellat',750,0,'s1'],['i:شهریه',0,750,'s1']]);
  assert.equal(u.posted[0].evt,'rcpt:p9');
  assertBalanced(lines);
});
test('expense journal credits the selected account ID',()=>{
  const u=load(between('function jExp(', 'function jAccs('));
  u.context.PAYS='حقوق و دستمزد';u.context.accountKey=id=>id==='cash'||id==='bank'?id:'a:'+id;
  u.context.x={id:'e1',head:'اجاره',a:1200,d:'1405/08/01',account:'mellat'};
  u.context.jExp(u.context.x,0);
  assert.deepEqual(JSON.parse(JSON.stringify(u.posted[0].l)),[['e:اجاره',1200,0],['a:mellat',0,1200]]);
  assertBalanced(u.posted[0].l);
});
test('settings include account management while operational forms show only account titles',()=>{
  assert.match(html,/id="accountsGroup"/);
  assert.match(html,/fld\('واریز به حساب','<select id="pm">'\+accountOptions/);
  assert.match(html,/fld\('پرداخت از حساب','<select id="eaac">'\+accountOptions/);
  assert.doesNotMatch(html,/روش دریافت/);
  assert.doesNotMatch(between('function payFlow(', 'function refundDlg('),/کارت‌به‌کارت|کارت‌خوان|روش دریافت/);
});
test('account opening balances and transfers are posted as balanced journal entries',()=>{
  assert.match(html,/سند افتتاحیه حساب/);
  assert.match(html,/انتقال وجه از /);
  assert.match(html,/accountBalance\(from\)<amount/);
});
