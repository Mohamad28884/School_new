const test=require('node:test'),assert=require('node:assert');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch(_){}
const skip=!DatabaseSync&&'node:sqlite is not available';
const AC=require('../accounting-core.js');
const data=()=>({accounts:[{id:'cash',name:'صندوق'}],accTree:[],codes:{'i:شهریه':'4101'},periods:[{id:'p',title:'1405',from:'1405/07/01',to:'1406/06/31',st:'open'}],
  jr:Array.from({length:800},(_,k)=>{const a=1000+((k*7919)%5000000);return {id:'e'+k,no:k+1,d:'1405/'+String(7+k%6).padStart(2,'0')+'/15',t:'سند',ref:'',ev:'ev'+k,st:'final',l:[['cash',a,0,'s1'],[k%2?'i:شهریه':'i:سرویس',0,a,'s1']]}})});
const make=S=>{const db=new DatabaseSync(':memory:'),J=require('../data/journal-repository.cjs'),journal=J.open(db);if(S)journal.import(S);
  return {db,J,journal,finance:require('../data/finance-repository.cjs').open(db)}};
const entry=(over={})=>({id:'new',d:'1405/10/02',t:'دریافت',ev:'rcpt:pay1',l:[['cash',500,0],['i:شهریه',0,500]],...over});

test('journal: round trip is identical',{skip},()=>{const S=data();assert.deepStrictEqual(make(S).journal.export(),S)});
test('journal: turnover equals the app trial balance',{skip},()=>{
  const S=data(),{journal}=make(S),range={from:'1405/09/01',to:'1405/11/30'};
  const app=AC.trial(S.jr,[],k=>({code:'1101',title:k}),range).rows,sql=new Map(journal.turnover(range).map(r=>[r.key,r]));
  assert.strictEqual(sql.size,app.length);
  for(const r of app){const x=sql.get(r.key);assert.strictEqual(x.td,r.turnDr);assert.strictEqual(x.tc,r.turnCr);assert.strictEqual(x.od-x.oc,r.openDr-r.openCr)}
});
test('journal: unbalanced, closed period and repeated event',{skip},()=>{
  const {journal}=make(data());
  assert.throws(()=>journal.post(entry({l:[['cash',5,0],['eq',0,4]]})));
  assert.throws(()=>journal.post(entry({d:'1404/01/01'})));
  assert.strictEqual(journal.post(entry()),801);assert.strictEqual(journal.post(entry({id:'again'})),801);
});
test('receipt: payment and document succeed or fail together',{skip},()=>{
  const {db,J,journal,finance}=make(data());
  finance.importFees([{id:'f',sid:'s1',head:'شهریه',p:[{a:1000,due:'',pays:[]}]}]);
  const alloc=[{claim:'f',part:0,pay:{id:'pay1',a:500}}];
  assert.throws(()=>J.recordReceipt(db,finance,journal,alloc,entry({d:'1404/01/01'})));
  assert.strictEqual(finance.stats('s1','1405/10/02').paid,0);assert.strictEqual(journal.export().jr.length,800);
  J.recordReceipt(db,finance,journal,alloc,entry());
  assert.strictEqual(finance.stats('s1','1405/10/02').paid,500);assert.strictEqual(journal.export().jr.length,801);
});
