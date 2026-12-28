const test=require('node:test'),assert=require('node:assert');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch(_){}
const skip=!DatabaseSync&&'node:sqlite is not available';
const school=require('../tools/synthetic-school.cjs');
const make=S=>{const {open}=require('../data/students-repository.cjs'),db=new DatabaseSync(':memory:'),r=open(db);if(S)r.importSnapshot(S);return r};

test('repository: round trip is identical to S',{skip},()=>{
  const S=school(500);S.students[0].custom={a:1};delete S.students[1].cid;S.students[2]={id:'old',name:'فقط نام'};
  const out=make(S).exportSnapshot();
  for(const k of ['year','grades','classes','students'])assert.deepStrictEqual(out[k],S[k]);
});
test('repository: keyset pages cover everyone once',{skip},()=>{
  const r=make(school(257)),ids=[];let after=0;
  do{const p=r.list({after,limit:50});ids.push(...p.items.map(s=>s.id));after=p.next}while(after);
  assert.strictEqual(new Set(ids).size,257);assert.strictEqual(ids.length,257);
});
test('repository: search, class filter and counts match S',{skip},()=>{
  const S=school(200);S.students[7].ln='كريمي‌نژاد';const r=make(S);
  assert.strictEqual(r.list({q:'کریمی نژاد'}).items[0].id,'s7');
  assert.strictEqual(r.list({q:'%'}).items.length,0);
  assert.deepStrictEqual(r.list({classId:'c1',limit:500}).items.map(s=>s.id),S.students.filter(s=>s.cid==='c1').map(s=>s.id));
  for(const c of r.countByClass())assert.strictEqual(c.n,S.students.filter(s=>s.cid===c.cid).length);
});
test('repository: create, update, duplicate, remove',{skip},()=>{
  const r=make(school(10));
  assert.throws(()=>r.create({name:'x',nid:'1000000001'}),{code:'DUPLICATE'});
  r.update('s1',{cid:'c2',phone:'1'});assert.strictEqual(r.get('s1').cid,'c2');assert.strictEqual(r.get('s1').phone,'1');
  assert.throws(()=>r.update('s2',{nid:'1000000001'}),{code:'DUPLICATE'});
  r.remove('s1');assert.strictEqual(r.get('s1'),null);
  assert.ok(r.create({name:'دوباره',nid:'1000000001'}));
});
test('repository: failed import leaves nothing behind',{skip},()=>{
  const S=school(20);S.students[10].id=S.students[9].id;const r=make();
  assert.throws(()=>r.importSnapshot(S));assert.strictEqual(r.list().items.length,0);
});
