'use strict';
const runTx=require('./tx.cjs');
/* مخزن مطالبات، اقساط و دریافت‌ها. مبالغ عدد صحیح ریالی‌اند. هنوز به برنامه وصل نیست؛
   ثبت سند حسابداری هم‌زمان با دریافت، با انتقال دفتر روزنامه اضافه می‌شود. */
const SQL=`
CREATE TABLE IF NOT EXISTS fee_claims(seq INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, student_uid TEXT NOT NULL, head TEXT, extra TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fee_parts(seq INTEGER PRIMARY KEY, claim_uid TEXT NOT NULL REFERENCES fee_claims(uid) ON DELETE CASCADE,
  amount INTEGER NOT NULL, due TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fee_pays(seq INTEGER PRIMARY KEY, part_seq INTEGER NOT NULL REFERENCES fee_parts(seq) ON DELETE CASCADE,
  uid TEXT, amount INTEGER NOT NULL, extra TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_claims_student ON fee_claims(student_uid);
CREATE INDEX IF NOT EXISTS idx_parts_claim ON fee_parts(claim_uid);
CREATE INDEX IF NOT EXISTS idx_pays_part ON fee_pays(part_seq);
`;
const money=(v,where)=>{if(!Number.isSafeInteger(v))throw new Error('amount is not an integer rial value at '+where+': '+v);return v};
const omit=(o,keys)=>JSON.stringify(Object.fromEntries(Object.entries(o).filter(([k])=>!keys.includes(k))));

function open(db){
  db.exec('PRAGMA foreign_keys=ON');db.exec(SQL);
  const q=new Map(),P=s=>q.get(s)||q.set(s,db.prepare(s)).get(s);
  const tx=fn=>runTx(db,fn);
  const addPay=(part,p)=>P('INSERT INTO fee_pays(part_seq,uid,amount,extra) VALUES(?,?,?,?)').run(part,p.id??null,money(p.a,'payment '+p.id),JSON.stringify(p));
  const insert=f=>{
    P('INSERT INTO fee_claims(uid,student_uid,head,extra) VALUES(?,?,?,?)').run(f.id,f.sid,f.head??null,omit(f,['p']));
    parts(f);
  };
  const parts=f=>{
    for(const i of f.p){
      const r=P('INSERT INTO fee_parts(claim_uid,amount,due,extra) VALUES(?,?,?,?)').run(f.id,money(i.a,'claim '+f.id),i.due||'',omit(i,i.pays&&i.pays.length?['pays']:[]));
      for(const p of i.pays||[])addPay(Number(r.lastInsertRowid),p);
    }
  };
  const part=i=>{const o=JSON.parse(i.extra),rows=P('SELECT extra FROM fee_pays WHERE part_seq=? ORDER BY seq').all(i.seq);
    if(rows.length)o.pays=rows.map(p=>JSON.parse(p.extra));return o};
  const build=c=>({...JSON.parse(c.extra),p:P('SELECT seq,extra FROM fee_parts WHERE claim_uid=? ORDER BY seq').all(c.uid).map(part)});
  const PARTS=`SELECT c.student_uid AS sid,i.amount AS a,i.due,COALESCE((SELECT SUM(amount) FROM fee_pays p WHERE p.part_seq=i.seq),0) AS net
    FROM fee_claims c JOIN fee_parts i ON i.claim_uid=c.uid`;
  const SUM=`COALESCE(SUM(a),0) AS tot,COALESCE(SUM(MIN(a,net)),0) AS paid,COALESCE(SUM(MAX(net-a,0)),0) AS cr,
    COALESCE(SUM(CASE WHEN a>MIN(a,net) AND due<>'' AND due<? THEN a-MIN(a,net) ELSE 0 END),0) AS od`;
  const nums=r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,money(Number(v),k)]));
  const sync={insert,
    replace(f){P('UPDATE fee_claims SET student_uid=?,head=?,extra=? WHERE uid=?').run(f.sid,f.head??null,omit(f,['p']),f.id);
      P('DELETE FROM fee_parts WHERE claim_uid=?').run(f.id);parts(f)},
    remove(id){P('DELETE FROM fee_claims WHERE uid=?').run(id)}};
  return {sync,
    importFees(fees){return tx(()=>{if(P('SELECT 1 AS x FROM fee_claims LIMIT 1').get())throw new Error('fees already imported');fees.forEach(insert)})},
    exportFees(){return P('SELECT uid,extra FROM fee_claims ORDER BY seq').all().map(build)},
    ofStudent(sid){return P('SELECT uid,extra FROM fee_claims WHERE student_uid=? ORDER BY seq').all(sid).map(build)},
    addClaims(list){return tx(()=>list.forEach(insert))},
    /* چند تخصیص در یک تراکنش: [{claim,part(از صفر),pay:{id,d,m,account,a}}] */
    pay(allocations){return tx(()=>{for(const x of allocations){
      const i=P('SELECT seq FROM fee_parts WHERE claim_uid=? ORDER BY seq LIMIT 1 OFFSET ?').get(x.claim,x.part);
      if(!i)throw new Error('installment not found: '+x.claim);
      if(x.pay.id&&P('SELECT 1 AS x FROM fee_pays WHERE uid=?').get(x.pay.id))throw new Error('payment already recorded: '+x.pay.id);
      addPay(Number(i.seq),x.pay);
    }})},
    /* withdrawn: همان قاعدهٔ برنامه برای دانش‌آموز انصرافی (بدهی فعال صفر، مانده در dorm) */
    stats(sid,today,withdrawn=false){const {tot,paid,cr,od}=nums(P(`SELECT ${SUM} FROM (${PARTS} WHERE c.student_uid=?)`).get(today,sid)),wd=!!withdrawn;
      return {tot,paid,rem:wd?0:tot-paid,od:wd?0:od,cr,dorm:wd?tot-paid:0,wd}},
    totals(today){return nums(P(`SELECT ${SUM} FROM (${PARTS})`).get(today))},
  };
}
module.exports={open};
