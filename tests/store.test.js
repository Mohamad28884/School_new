const test=require('node:test'),assert=require('node:assert');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch(_){}
const skip=!DatabaseSync&&'node:sqlite is not available';
const school=require('../tools/synthetic-school.cjs');
const make=()=>require('../data/store.cjs').open(new DatabaseSync(':memory:'));
const full=()=>{const S=school(100);S.students[0].phone=9121111111;S.students[1].father=null;S.students[2].cid='';S.students[3].cid='gone';
  return Object.assign(S,{fees:[{id:'f1',sid:'s0',head:'شهریه',k:'t',p:[{a:1000,due:'',pays:[]},{a:5,due:'1405/01/01'}]}],
    jr:[{id:'j1',no:1,d:'1405/07/01',t:'سند',l:[['cash',10,0],['eq',0,10]]}],accounts:[{id:'cash'}],
    staff:[{id:'t1',name:'کارمند',salary:100000000}],payroll:[{id:'p1',sid:'t1',net:90000000}],exp:[],paySet:{ei:7,items:[]},supports:['x'],unknownFutureKey:{a:[1]}})};

test('store: the whole S survives the round trip',{skip},()=>{const S=full(),r=make();r.importAll(S);assert.deepStrictEqual(r.exportAll(),S)});
test('store: anything that would be lost aborts the whole import',{skip},()=>{
  const S=full();S.classes[0].teacher='نام';const r=make();
  assert.throws(()=>r.importAll(S),{code:'MISMATCH'});assert.deepStrictEqual(r.exportAll().students,undefined);
  assert.strictEqual(r.students.list().items.length,0);assert.strictEqual(r.finance.exportFees().length,0);
});

test('store: only changed records are written',{skip},()=>{
  const S=full(),r=make();r.saveAll(S);
  assert.deepStrictEqual(r.saveAll(S),{written:0,removed:0});
  S.students[50].phone='1';S.staff[0].salary=5;
  assert.deepStrictEqual(r.saveAll(S),{written:2,removed:0});assert.deepStrictEqual(r.exportAll(),S);
});
test('store: 300 random saves always read back identical',{skip},()=>{
  let seed=7;const rnd=n=>(seed=(seed*48271)%2147483647)%n;
  const S=full(),r=make();r.saveAll(S);let id=0;
  const pick=a=>a[rnd(a.length)],drop=a=>a.length&&a.splice(rnd(a.length),1);
  const ops=[
    ()=>S.students.push({id:'n'+(++id),name:'جدید',cid:pick(S.classes)?.id}),
    ()=>drop(S.students),()=>{const s=pick(S.students);if(s)s.cid=pick(S.classes)?.id||''},
    ()=>S.students.reverse(),()=>drop(S.classes),()=>S.classes.push({id:'nc'+(++id),gid:pick(S.grades).id,name:'ک'}),
    ()=>{pick(S.grades).name='پایه '+(++id)},()=>{S.year='14'+rnd(3)},
    ()=>S.fees.push({id:'nf'+(++id),sid:'s1',head:'h',p:[{a:rnd(1000),due:'',pays:[]}]}),
    ()=>{const f=pick(S.fees);if(f)f.p[0].pays=[{id:'y'+(++id),a:rnd(500)}]},()=>drop(S.fees),
    ()=>S.jr.push({id:'nj'+(++id),no:id,d:'1405/08/01',t:'x',l:[['cash',7,0],['eq',0,7]]}),()=>drop(S.jr),
    ()=>S.exp.push({id:'x'+(++id),a:1}),()=>drop(S.exp),()=>S.staff.unshift({id:'st'+(++id)}),()=>{S.supports.push('v'+(++id))},
    ()=>S.accounts.push({id:'a'+(++id)}),()=>{S.paySet.ei=rnd(20)},()=>{if(S.extraKey)delete S.extraKey;else S.extraKey=id},
  ];
  for(let i=0;i<300;i++){for(let k=rnd(3);k>=0;k--)ops[rnd(ops.length)]();
    r.saveAll(S);assert.deepStrictEqual(r.exportAll(),JSON.parse(JSON.stringify(S)),'save #'+i)}
});
test('store: a failed save changes nothing and the next one works',{skip},()=>{
  const S=full(),r=make();r.saveAll(S);const before=r.exportAll();
  S.students[5].phone='9';S.fees[0].p[0].a=1.5;
  assert.throws(()=>r.saveAll(S),/integer/);assert.deepStrictEqual(r.exportAll(),before);
  S.fees[0].p[0].a=2;r.saveAll(S);assert.deepStrictEqual(r.exportAll(),JSON.parse(JSON.stringify(S)));
});
