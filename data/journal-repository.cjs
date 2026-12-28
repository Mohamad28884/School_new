'use strict';
/* دفتر روزنامه و اسناد پایهٔ حسابداری (حساب‌ها، درخت، کدها، دوره‌ها). اعتبارسنجی از همان هستهٔ برنامه. */
const AC=require('../accounting-core.js'),AX=require('../accounting-ext.js'),tx=require('./tx.cjs');
const SQL=`
CREATE TABLE IF NOT EXISTS jr_docs(seq INTEGER PRIMARY KEY, uid TEXT NOT NULL UNIQUE, no INTEGER, date TEXT NOT NULL, ev TEXT NOT NULL DEFAULT '', extra TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jr_rows(seq INTEGER PRIMARY KEY, doc_seq INTEGER NOT NULL REFERENCES jr_docs(seq) ON DELETE CASCADE,
  account TEXT NOT NULL, debit INTEGER NOT NULL, credit INTEGER NOT NULL, raw TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS app_docs(name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_jr_date ON jr_docs(date,no);
CREATE INDEX IF NOT EXISTS idx_jr_ev ON jr_docs(ev) WHERE ev<>'';
CREATE INDEX IF NOT EXISTS idx_jr_rows_doc ON jr_rows(doc_seq);
CREATE INDEX IF NOT EXISTS idx_jr_rows_account ON jr_rows(account);
`;
const DOCS=['accounts','accTree','codes','periods'];
const amount=v=>{const x=Number(v)||0;if(!Number.isSafeInteger(x))throw new Error('amount is not an integer rial value: '+v);return x};

function open(db){
  db.exec('PRAGMA foreign_keys=ON');db.exec(SQL);
  const q=new Map(),P=s=>q.get(s)||q.set(s,db.prepare(s)).get(s);
  const head=({l,...rest})=>[rest.no??null,String(rest.d),rest.ev||'',JSON.stringify(rest)];
  const rows=(seq,l)=>{for(const z of l)P('INSERT INTO jr_rows(doc_seq,account,debit,credit,raw) VALUES(?,?,?,?,?)').run(seq,z[0],amount(z[1]),amount(z[2]),JSON.stringify(z))};
  const insert=e=>{const r=P('INSERT INTO jr_docs(uid,no,date,ev,extra) VALUES(?,?,?,?,?)').run(e.id,...head(e));rows(r.lastInsertRowid,e.l)};
  const sync={insert,
    replace(e){const {seq}=P('SELECT seq FROM jr_docs WHERE uid=?').get(e.id);P('UPDATE jr_docs SET no=?,date=?,ev=?,extra=? WHERE seq=?').run(...head(e),seq);P('DELETE FROM jr_rows WHERE doc_seq=?').run(seq);rows(seq,e.l)},
    remove(id){P('DELETE FROM jr_docs WHERE uid=?').run(id)},
    doc(name,v){if(v===undefined)P('DELETE FROM app_docs WHERE name=?').run(name);else P('INSERT INTO app_docs(name,value) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value').run(name,JSON.stringify(v))}};
  const build=r=>({...JSON.parse(r.extra),l:P('SELECT raw FROM jr_rows WHERE doc_seq=? ORDER BY seq').all(r.seq).map(z=>JSON.parse(z.raw))});
  const doc=name=>{const r=P('SELECT value FROM app_docs WHERE name=?').get(name);return r?JSON.parse(r.value):undefined};
  return {sync,
    import(S){return tx(db,()=>{
      if(P('SELECT 1 AS x FROM jr_docs LIMIT 1').get())throw new Error('journal already imported');
      for(const k of DOCS)if(S[k]!==undefined)P('INSERT INTO app_docs(name,value) VALUES(?,?)').run(k,JSON.stringify(S[k]));
      (S.jr||[]).forEach(insert);
    })},
    export(){const out={jr:P('SELECT seq,extra FROM jr_docs ORDER BY seq').all().map(build)};for(const k of DOCS){const v=doc(k);if(v!==undefined)out[k]=v}return out},
    /* ثبت سند؛ رویداد تکراری (ev) دوباره ثبت نمی‌شود */
    post(e){return tx(db,()=>{
      if(e.ev){const old=P("SELECT no FROM jr_docs WHERE ev=? AND ev<>'' ORDER BY seq LIMIT 1").get(e.ev);if(old)return Number(old.no)}
      const l=e.l.filter(z=>z[1]||z[2]),bad=AC.validate(l);if(bad)throw new Error(bad);
      const period=AX.periodCheck(doc('periods'),e.d);if(!period.ok)throw new Error(period.reason);
      const no=Number(P('SELECT COALESCE(MAX(no),0) AS m FROM jr_docs').get().m)+1;
      insert({...e,no,l});return no;
    })},
    turnover({from='',to=''}={}){return P(`SELECT r.account,
        SUM(CASE WHEN d.date<? THEN r.debit ELSE 0 END) AS od,SUM(CASE WHEN d.date<? THEN r.credit ELSE 0 END) AS oc,
        SUM(CASE WHEN d.date>=? THEN r.debit ELSE 0 END) AS td,SUM(CASE WHEN d.date>=? THEN r.credit ELSE 0 END) AS tc
      FROM jr_rows r JOIN jr_docs d ON d.seq=r.doc_seq WHERE (?='' OR d.date<=?) GROUP BY r.account`)
      .all(from,from,from,from,to,to).map(x=>({key:x.account,od:amount(x.od),oc:amount(x.oc),td:amount(x.td),tc:amount(x.tc)}))},
  };
}
/* دریافت شهریه و سند آن با هم ثبت می‌شوند یا هیچ‌کدام */
const recordReceipt=(db,finance,journal,allocations,entry)=>tx(db,()=>{finance.pay(allocations);return journal.post(entry)});
module.exports={open,recordReceipt};
