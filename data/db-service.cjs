'use strict';
/* سرویس سمت فرایند اصلی: باز کردن با کلید برنامه، خواندن و ذخیره.
   Database: سازندهٔ better-sqlite3-multiple-ciphers (در آزمون، node:sqlite بدون رمز). */
const fs=require('node:fs');
const Store=require('./store.cjs'),{dbKey}=require('./db-key.cjs');

function createService({Database,file}){
  let db=null,store=null;
  const connect=(path,master)=>{
    const d=new Database(path);
    try{
      d.exec("PRAGMA key='"+dbKey(master)+"'");
      d.prepare('SELECT COUNT(*) AS n FROM sqlite_master').get(); /* کلید اشتباه همین‌جا خطا می‌دهد */
      d.exec('PRAGMA journal_mode=WAL');d.exec('PRAGMA synchronous=FULL');
      return d;
    }catch(e){d.close();throw e}
  };
  const clean=p=>{for(const x of ['','-wal','-shm'])fs.rmSync(p+x,{force:true})};
  const close=()=>{if(db)db.close();db=store=null};
  const unlock=master=>{db=connect(file,master);store=Store.open(db)};
  return {
    exists:()=>fs.existsSync(file),
    close,
    load(master){close();unlock(master);return store.exportAll()},
    save(S){if(!store)throw new Error('database is locked');return store.saveAll(S)},
    /* انتقال اولیه روی فایل موقت؛ فقط پس از موفقیت کامل جای فایل اصلی می‌نشیند.
       دادهٔ قدیمی برنامه دست نمی‌خورد. */
    migrate(S,master){
      if(fs.existsSync(file))throw new Error('database already exists');
      const tmp=file+'.migrating';clean(tmp);
      let d;
      try{d=connect(tmp,master);Store.open(d).importAll(S);d.exec('PRAGMA wal_checkpoint(TRUNCATE)');d.close();d=null}
      catch(e){if(d)d.close();clean(tmp);throw e}
      fs.renameSync(tmp,file);clean(tmp);unlock(master);
    },
  };
}
module.exports={createService};
