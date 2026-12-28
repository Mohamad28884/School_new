'use strict';
/* مخزن دادهٔ مقطع/پایه/کلاس/دانش‌آموز (مرحلهٔ ۴، بخش اول).
   db: هر درایور همگام با exec(sql) و prepare(sql).run/get/all (better-sqlite3 یا node:sqlite).
   شناسه‌های رشته‌ای برنامه در ستون uid حفظ می‌شوند. هنوز به برنامه وصل نیست. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),runTx=require('./tx.cjs');
const SCHEMA=path.join(__dirname,'..','docs','db-phase1','madreseyar_schema_v2_1.sql');
const MIGRATION=`
/* برنامه نام تکراری پایه و کلاس را مجاز می‌داند؛ قیدهای یکتایی نام برداشته می‌شوند */
DROP TABLE stages; DROP TABLE grades; DROP TABLE classes;
CREATE TABLE stages(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, name TEXT NOT NULL);
CREATE TABLE grades(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE,
  stage_id INTEGER NOT NULL REFERENCES stages(id), name TEXT NOT NULL, UNIQUE(id,stage_id));
CREATE TABLE classes(id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE,
  grade_id INTEGER NOT NULL REFERENCES grades(id), name TEXT NOT NULL, academic_year TEXT NOT NULL,
  capacity INTEGER, is_archived INTEGER NOT NULL DEFAULT 0, UNIQUE(id,academic_year));
DROP TABLE students;
CREATE TABLE students(
  id INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE,
  first_name TEXT, last_name TEXT, full_name TEXT, father_name TEXT, gender TEXT,
  national_id TEXT, student_code TEXT, birth_date TEXT, phone TEXT, address TEXT,
  batch_uid TEXT, extra TEXT, search_text TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0 CHECK(is_deleted IN (0,1)),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX idx_students_nid ON students(national_id) WHERE is_deleted=0;
CREATE INDEX idx_students_code ON students(student_code) WHERE is_deleted=0;
CREATE INDEX idx_students_batch ON students(batch_uid);
INSERT INTO schema_migrations(version,description) VALUES(2,'students module: string ids, app fields');
`;
/* نام فیلد برنامه ← ستون */
const F={fn:'first_name',ln:'last_name',name:'full_name',father:'father_name',gender:'gender',nid:'national_id',sn:'student_code',bd:'birth_date',phone:'phone',addr:'address',batch:'batch_uid'};
const KEYS=Object.keys(F);
const norm=s=>String(s??'').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\u200c/g,' ').replace(/\s+/g,' ').trim().toLowerCase();

function open(db){
  db.exec('PRAGMA foreign_keys=ON');
  const has=db.prepare("SELECT 1 AS x FROM sqlite_master WHERE name='schema_migrations'").get();
  if(!has){
    db.exec(fs.readFileSync(SCHEMA,'utf8'));
    db.exec('BEGIN');try{db.exec(MIGRATION);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  }
  const q=new Map(),P=sql=>q.get(sql)||q.set(sql,db.prepare(sql)).get(sql);
  let year='';
  const tx=fn=>runTx(db,fn);
  const idOf=(table,uid)=>{const r=P(`SELECT id FROM ${table} WHERE uid=?`).get(uid);if(!r)throw new Error(table+' not found: '+uid);return r.id};

  const hasClass=c=>!!(c&&P('SELECT 1 AS x FROM classes WHERE uid=?').get(c));
  const columns=s=>{
    const extra={};for(const k in s)if(k!=='id'&&k!=='cid'&&!KEYS.includes(k))extra[k]=s[k];
    /* مقدار غیرمتنی و کلاس ناموجود عیناً نگه داشته می‌شوند */
    for(const k of KEYS)if(s[k]!==undefined&&typeof s[k]!=='string')extra[k]=s[k];
    if(s.cid!==undefined&&!hasClass(s.cid))extra.cid=s.cid;
    return [...KEYS.map(k=>s[k]==null?null:String(s[k])),Object.keys(extra).length?JSON.stringify(extra):null,
      norm([s.name,s.fn,s.ln,s.father,s.nid,s.sn,s.phone].filter(Boolean).join(' '))];
  };
  const COLS=[...KEYS.map(k=>F[k]),'extra','search_text'];
  const toApp=r=>{
    const s={id:r.uid};
    for(const k of KEYS)if(r[F[k]]!=null)s[k]=r[F[k]];
    if(r.class_uid!=null)s.cid=r.class_uid;
    return r.extra?Object.assign(s,JSON.parse(r.extra)):s;
  };
  const SELECT=`SELECT s.*,c.uid AS class_uid FROM students s
    LEFT JOIN enrollments e ON e.student_id=s.id AND e.academic_year=? AND e.status='active'
    LEFT JOIN classes c ON c.id=e.class_id`;

  const enroll=(sid,cid)=>{
    P('DELETE FROM enrollments WHERE student_id=? AND academic_year=?').run(sid,year);
    if(hasClass(cid))P('INSERT INTO enrollments(student_id,class_id,academic_year) VALUES(?,?,?)').run(sid,idOf('classes',cid),year);
  };
  /* همان قاعدهٔ فرم برنامه: کد ملی و شمارهٔ دانش‌آموزی تکراری پذیرفته نمی‌شود. */
  const checkDuplicate=(s,selfUid)=>{
    for(const [k,col] of [['nid','national_id'],['sn','student_code']])
      if(s[k]&&P(`SELECT 1 AS x FROM students WHERE ${col}=? AND is_deleted=0 AND uid<>?`).get(s[k],selfUid))
        throw Object.assign(new Error('duplicate '+k),{code:'DUPLICATE',field:k});
  };
  const insert=s=>{
    const r=P(`INSERT INTO students(uid,${COLS}) VALUES(?,${COLS.map(()=>'?')})`).run(s.id,...columns(s));
    enroll(Number(r.lastInsertRowid),s.cid);
  };

  /* عملیات همگام‌سازی: داده از خود برنامه می‌آید و آن‌جا اعتبارسنجی شده است */
  const sync={
    insert,
    replace(s){P(`UPDATE students SET ${COLS.map(c=>c+'=?')},updated_at=datetime('now') WHERE uid=?`).run(...columns(s),s.id);enroll(idOf('students',s.id),s.cid)},
    remove(uid){const id=idOf('students',uid);P('DELETE FROM enrollments WHERE student_id=?').run(id);P('DELETE FROM students WHERE id=?').run(id)},
    stage(k,name){P('INSERT INTO stages(uid,name) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET name=excluded.name').run(k,name||k)},
    grade(g){const st=idOf('stages',g.st);P('INSERT INTO grades(uid,stage_id,name) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET stage_id=excluded.stage_id,name=excluded.name').run(g.id,st,g.name)},
    klass(c){const g=idOf('grades',c.gid);P('INSERT INTO classes(uid,grade_id,name,academic_year) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET grade_id=excluded.grade_id,name=excluded.name').run(c.id,g,c.name,year)},
    removeClass(uid){P('DELETE FROM enrollments WHERE class_id=?').run(idOf('classes',uid));P('DELETE FROM classes WHERE uid=?').run(uid)},
    removeGrade(uid){P('DELETE FROM grades WHERE uid=?').run(uid)},
    /* تغییر سال یا ترتیب: بازنویسی کامل بخش آموزشی */
    clear(){for(const t of ['enrollments','students','classes','grades','stages'])P('DELETE FROM '+t).run();P("DELETE FROM settings WHERE key='year'").run()},
    year(y){year=String(y)},
  };
  const api={
    sync,
    setYear(y){year=String(y)},
    get(uid){const r=P(SELECT+' WHERE s.uid=? AND s.is_deleted=0').get(year,uid);return r?toApp(r):null},
    /* صفحه‌بندی Keyset به ترتیب ثبت */
    list({after=0,limit=100,q='',classId=null}={}){
      const where=['s.is_deleted=0','s.id>?'],args=[year,after];
      if(classId){where.push('e.class_id=?');args.push(idOf('classes',classId))}
      for(const w of norm(q).split(' ').filter(Boolean)){where.push("s.search_text LIKE ? ESCAPE '\\'");args.push('%'+w.replace(/[\\%_]/g,'\\$&')+'%')}
      const n=Math.min(Math.max(limit|0,1),500);
      const rows=P(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY s.id LIMIT ?`).all(...args,n+1);
      const page=rows.slice(0,n);
      return {items:page.map(toApp),next:rows.length>n?Number(page[n-1].id):null};
    },
    countByClass(){return P(`SELECT c.uid AS cid,COUNT(*) AS n FROM enrollments e JOIN classes c ON c.id=e.class_id JOIN students s ON s.id=e.student_id
      WHERE e.academic_year=? AND e.status='active' AND s.is_deleted=0 GROUP BY c.id`).all(year).map(r=>({cid:r.cid,n:Number(r.n)}))},
    create(s){return tx(()=>{const v={...s,id:s.id||crypto.randomUUID()};checkDuplicate(v,v.id);if(v.cid)idOf('classes',v.cid);insert(v);return v.id})},
    update(uid,patch){return tx(()=>{
      const old=api.get(uid);if(!old)throw new Error('student not found');
      const v={...old,...patch,id:uid};if(patch.cid)idOf('classes',patch.cid);
      checkDuplicate(Object.fromEntries(['nid','sn'].filter(k=>v[k]!==old[k]).map(k=>[k,v[k]])),uid);
      P(`UPDATE students SET ${COLS.map(c=>c+'=?')},updated_at=datetime('now') WHERE uid=?`).run(...columns(v),uid);
      if('cid' in patch)enroll(idOf('students',uid),v.cid);
    })},
    remove(uid){P("UPDATE students SET is_deleted=1,updated_at=datetime('now') WHERE uid=?").run(uid)},
    /* انتقال یک‌بارهٔ دادهٔ فعلی؛ همه یا هیچ */
    importSnapshot(S){return tx(()=>{
      if(P('SELECT 1 AS x FROM students LIMIT 1').get()||P('SELECT 1 AS x FROM stages LIMIT 1').get())throw new Error('database is not empty');
      year=String(S.year);
      P("INSERT INTO settings(key,value) VALUES('year',?)").run(JSON.stringify(S.year));
      const names=S.stN||{},keys=[...new Set([...(S.stages||[]),...(S.grades||[]).map(g=>g.st)])];
      for(const k of keys)P('INSERT INTO stages(uid,name) VALUES(?,?)').run(k,names[k]||k);
      for(const g of S.grades||[])P('INSERT INTO grades(uid,stage_id,name) VALUES(?,?,?)').run(g.id,idOf('stages',g.st),g.name);
      for(const c of S.classes||[])P('INSERT INTO classes(uid,grade_id,name,academic_year) VALUES(?,?,?,?)').run(c.id,idOf('grades',c.gid),c.name,year);
      for(const s of S.students||[])insert(s);
    })},
    exportSnapshot(){return {
      year:JSON.parse(P("SELECT value FROM settings WHERE key='year'").get().value),
      grades:P('SELECT g.uid AS id,t.uid AS st,g.name FROM grades g JOIN stages t ON t.id=g.stage_id ORDER BY g.id').all().map(r=>({...r})),
      classes:P('SELECT c.uid AS id,g.uid AS gid,c.name FROM classes c JOIN grades g ON g.id=c.grade_id ORDER BY c.id').all().map(r=>({...r})),
      students:P(SELECT+' WHERE s.is_deleted=0 ORDER BY s.id').all(year).map(toApp)};
    },
  };
  const y=db.prepare("SELECT value FROM settings WHERE key='year'").get();if(y)year=String(JSON.parse(y.value));
  return api;
}
module.exports={open,norm};
