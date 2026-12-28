const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch(_){}
const skip=!DatabaseSync&&'node:sqlite is not available';
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
/* همان توابع محاسبهٔ خود برنامه */
const cut=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i,a);return html.slice(i,j)};
const appStats=new Function('feesOf','stu','todayJ','ds',cut('const paidOf=','\nconst stats=')+'\n'+cut('const stats=sid=>','\n')+'\nreturn stats');
const fees=()=>{let n=0;return Array.from({length:600},(_,k)=>({id:'f'+k,sid:'s'+(k%97),head:k%3?'شهریه':'سرویس',k:k%3?'t':'o',u:1,
  p:[0,1,2].map(j=>{const a=1000000+((k*7919+j*104729)%90000000),x=(k+j)%5;
    const pays=[[],[a],[Math.floor(a/3)],[a+50000],[a,-12345]][x].map(v=>({id:'p'+(++n),d:'1405/08/01',m:'نقد',account:'cash',a:v}));
    return {a,due:['','1405/01/01','1406/01/01'][(k+j)%3],pays}})}))};
const make=F=>{const r=require('../data/finance-repository.cjs').open(new DatabaseSync(':memory:'));if(F)r.importFees(F);return r};
const TODAY='1405/10/02';

test('finance: round trip is identical',{skip},()=>{const F=fees();assert.deepStrictEqual(make(F).exportFees(),F)});
test('finance: balances equal the app, to the rial',{skip},()=>{
  const F=fees(),r=make(F),stats=appStats(sid=>F.filter(f=>f.sid===sid),()=>null,()=>0,()=>TODAY);
  const sum={tot:0,paid:0,cr:0,od:0};
  for(let k=0;k<97;k++){const a=stats('s'+k),b=r.stats('s'+k,TODAY);assert.deepStrictEqual(b,a);for(const key in sum)sum[key]+=a[key]}
  assert.deepStrictEqual(r.totals(TODAY),sum);
});
test('finance: withdrawn student stats equal the app',{skip},()=>{
  const F=fees(),r=make(F),stats=appStats(sid=>F.filter(f=>f.sid===sid),()=>({wd:1}),()=>0,()=>TODAY);
  for(let k=0;k<97;k++)assert.deepStrictEqual(r.stats('s'+k,TODAY,true),stats('s'+k));
});
test('finance: payment is all-or-nothing and not repeatable',{skip},()=>{
  const r=make(fees()),before=r.totals(TODAY),pay=id=>({claim:'f0',part:0,pay:{id,d:'1405/10/02',a:1000}});
  assert.throws(()=>r.pay([pay('new1'),{...pay('new2'),claim:'nope'}]));assert.deepStrictEqual(r.totals(TODAY),before);
  r.pay([pay('new1')]);assert.throws(()=>r.pay([pay('new1')]));
});
test('finance: non-integer amount aborts the import',{skip},()=>{
  const F=fees();F[5].p[0].a=100.5;const r=make();
  assert.throws(()=>r.importFees(F),/integer/);assert.strictEqual(r.exportFees().length,0);
});
