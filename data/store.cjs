'use strict';
/* کل S روی SQLite. بخش‌های اختصاصی: آموزشی، شهریه، دفتر روزنامه.
   بقیه (کارکنان، حقوق، هزینه‌ها، تنظیمات و هر کلید ناشناخته): فهرست‌های شناسه‌دار سطر به سطر، باقی سند JSON. */
const {isDeepStrictEqual}=require('node:util'),tx=require('./tx.cjs');
const Students=require('./students-repository.cjs'),Finance=require('./finance-repository.cjs'),Journal=require('./journal-repository.cjs');
const SQL=`
CREATE TABLE IF NOT EXISTS app_keys(name TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('list','value','own')), value TEXT);
CREATE TABLE IF NOT EXISTS app_records(seq INTEGER PRIMARY KEY, name TEXT NOT NULL, uid TEXT NOT NULL, value TEXT NOT NULL, UNIQUE(name,uid));
`;
const OWN=['grades','classes','students','fees','jr','accounts','accTree','codes','periods'];
const isList=v=>Array.isArray(v)&&v.length>0&&v.every(x=>x&&typeof x.id==='string')&&new Set(v.map(x=>x.id)).size===v.length;

function open(db){
  const students=Students.open(db),finance=Finance.open(db),journal=Journal.open(db);db.exec(SQL);
  const q=new Map(),P=s=>q.get(s)||q.set(s,db.prepare(s)).get(s);
  const exportAll=()=>{
    if(!P('SELECT 1 AS x FROM app_keys LIMIT 1').get())return {};
    const e=students.exportSnapshot(),j=journal.export(),out={};
    const own={grades:e.grades,classes:e.classes,students:e.students,fees:finance.exportFees(),...j};
    for(const k of P('SELECT name,kind,value FROM app_keys ORDER BY rowid').all())
      out[k.name]=k.kind==='own'?own[k.name]:k.kind==='value'?JSON.parse(k.value):
        P('SELECT value FROM app_records WHERE name=? ORDER BY seq').all(k.name).map(r=>JSON.parse(r.value));
    return out;
  };
  /* آخرین وضعیتِ ذخیره‌شده، برای تشخیص رکوردهای تغییرکرده */
  let last=null;
  const same=isDeepStrictEqual;
  /* رکوردهای حذف/افزوده/تغییرکرده؛ rewrite وقتی ترتیب فهرست عوض شده باشد */
  const diff=(a=[],b=[])=>{
    const A=new Map(a.map(x=>[x.id,x])),B=new Set(b.map(x=>x.id));
    if(B.size!==b.length||b.some(x=>typeof x.id!=='string'))throw new Error('records need unique ids');
    const kept=a.filter(x=>B.has(x.id)).map(x=>x.id);
    const rewrite=kept.some((id,i)=>b[i].id!==id);
    return {rewrite,removed:a.filter(x=>rewrite||!B.has(x.id)),added:b.filter(x=>rewrite||!A.has(x.id)),
      changed:rewrite?[]:b.filter(x=>A.has(x.id)&&!same(A.get(x.id),x))};
  };
  const apply=(d,t,stats)=>{for(const x of d.removed)t.remove(x.id);for(const x of d.changed)t.replace(x);for(const x of d.added)t.insert(x);
    stats.written+=d.added.length+d.changed.length;stats.removed+=d.removed.length};
  const saveEducation=(old,src,stats)=>{
    const s=students.sync;let prev=old;
    let g=diff(prev.grades,src.grades),c=diff(prev.classes,src.classes);
    if(!same(prev.year,src.year)||g.rewrite||c.rewrite){
      s.clear();prev={};g=diff([],src.grades);c=diff([],src.classes);
      s.year(src.year);db.prepare("INSERT INTO settings(key,value) VALUES('year',?)").run(JSON.stringify(src.year??null));
    }
    for(const k of new Set([...(src.stages||[]),...(src.grades||[]).map(x=>x.st)]))s.stage(k,(src.stN||{})[k]);
    for(const x of [...g.added,...g.changed])s.grade(x);
    for(const x of [...c.added,...c.changed])s.klass(x);
    /* اول حذف کلاس‌ها، تا کلاسِ حذف‌شدهٔ دانش‌آموز عیناً در رکورد خودش بماند */
    for(const x of c.removed)s.removeClass(x.id);
    const d=diff(prev.students,src.students);
    /* اگر مجموعهٔ کلاس‌ها عوض شده، ثبت‌نام دانش‌آموزان همان کلاس‌ها دوباره ساخته می‌شود */
    const touched=new Set([...c.added,...c.removed].map(x=>x.id));
    if(touched.size&&!d.rewrite){const done=new Set([...d.added,...d.changed].map(x=>x.id));
      d.changed.push(...(src.students||[]).filter(x=>touched.has(x.cid)&&!done.has(x.id)))}
    apply(d,s,stats);
    for(const x of g.removed)s.removeGrade(x.id);
  };
  const saveKeys=(old,src,stats)=>{
    for(const k of Object.keys(old))if(!(k in src)){P('DELETE FROM app_keys WHERE name=?').run(k);P('DELETE FROM app_records WHERE name=?').run(k)}
    for(const [k,v] of Object.entries(src)){
      const kind=OWN.includes(k)?'own':isList(v)?'list':'value';
      if(k in old&&same(old[k],v))continue;
      P('INSERT INTO app_keys(name,kind,value) VALUES(?,?,?) ON CONFLICT(name) DO UPDATE SET kind=excluded.kind,value=excluded.value').run(k,kind,kind==='value'?JSON.stringify(v):null);
      if(kind==='own')continue;
      if(kind==='value'){P('DELETE FROM app_records WHERE name=?').run(k);stats.written++;continue}
      const d=diff(isList(old[k])?old[k]:[],v);
      if(!isList(old[k]))P('DELETE FROM app_records WHERE name=?').run(k);
      apply(d,{
        remove:id=>P('DELETE FROM app_records WHERE name=? AND uid=?').run(k,id),
        replace:x=>P('UPDATE app_records SET value=? WHERE name=? AND uid=?').run(JSON.stringify(x),k,x.id),
        insert:x=>P('INSERT INTO app_records(name,uid,value) VALUES(?,?,?)').run(k,x.id,JSON.stringify(x))},stats);
    }
  };

  return {students,finance,journal,exportAll,
    /* فقط تغییرها، در یک تراکنش. تنها راه نوشتن تا وقتی که برنامه مالک S است. */
    saveAll(S){
      const src=JSON.parse(JSON.stringify(S)),stats={written:0,removed:0};
      if(!P('SELECT 1 AS x FROM app_keys LIMIT 1').get()){this.importAll(src);last=src;return stats}
      const old=last||exportAll();
      try{tx(db,()=>{
        saveEducation(old,src,stats);
        apply(diff(old.fees,src.fees),finance.sync,stats);
        apply(diff(old.jr,src.jr),journal.sync,stats);
        for(const k of ['accounts','accTree','codes','periods'])if(!same(old[k],src[k]))journal.sync.doc(k,src[k]);
        saveKeys(old,src,stats);
      })}catch(e){last=null;if(old.year!==undefined)students.sync.year(old.year);throw e}
      last=src;return stats;
    },
    /* همه یا هیچ؛ خروجی باید عیناً با ورودی برابر باشد وگرنه چیزی ذخیره نمی‌شود */
    importAll(S){
      const src=JSON.parse(JSON.stringify(S));
      return tx(db,()=>{
        if(P('SELECT 1 AS x FROM app_keys LIMIT 1').get())throw new Error('database is not empty');
        students.importSnapshot(src);finance.importFees(src.fees||[]);journal.import(src);
        for(const [k,v] of Object.entries(src)){
          const kind=OWN.includes(k)?'own':isList(v)?'list':'value';
          P('INSERT INTO app_keys(name,kind,value) VALUES(?,?,?)').run(k,kind,kind==='value'?JSON.stringify(v):null);
          if(kind==='list')for(const x of v)P('INSERT INTO app_records(name,uid,value) VALUES(?,?,?)').run(k,x.id,JSON.stringify(x));
        }
        const out=exportAll(),bad=Object.keys(src).filter(k=>!isDeepStrictEqual(out[k],src[k]));
        if(bad.length)throw Object.assign(new Error('import mismatch: '+bad.join(', ')),{code:'MISMATCH',keys:bad});
      });
    },
  };
}
module.exports={open};
