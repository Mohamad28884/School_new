'use strict';
/* مرحلهٔ آزمایشی: نسخهٔ موازی در پایگاه رمزدار. منبع اصلی همان ذخیرهٔ فعلی برنامه است
   و هیچ خطای این‌جا به برنامه نمی‌رسد. در گزارش، دادهٔ شخصی نوشته نمی‌شود. */
const fs=require('node:fs'),path=require('node:path'),{isDeepStrictEqual}=require('node:util');
const {createService}=require('./db-service.cjs');

function createShadow({Database,dir}){
  const file=path.join(dir,'schoolyar-shadow.db'),logFile=path.join(dir,'schoolyar-shadow.log');
  const svc=createService({Database,file});
  let openKey=null;
  const log=text=>{try{
    if(fs.existsSync(logFile)&&fs.statSync(logFile).size>200000)fs.rmSync(logFile);
    fs.appendFileSync(logFile,new Date().toISOString()+' '+text+'\n');
  }catch(_){}};
  const drop=()=>{svc.close();openKey=null;for(const x of ['','-wal','-shm'])fs.rmSync(file+x,{force:true})};
  return {
    close(){svc.close();openKey=null},
    save(S,master){
      const started=Date.now();
      try{
        const src=JSON.parse(JSON.stringify(S));
        if(openKey!==master.toString('hex')&&svc.exists()){
          /* کلید عوض شده (مثلاً بازیابی پشتیبان حساب دیگر): نسخهٔ موازی از نو ساخته می‌شود */
          try{svc.load(master);openKey=master.toString('hex')}catch(e){log('rebuild: '+(e.code||e.message));drop()}
        }
        if(!svc.exists()){svc.migrate(src,master);openKey=master.toString('hex')}else svc.save(src);
        const out=svc.load(master);
        const bad=[...new Set([...Object.keys(src),...Object.keys(out)])].filter(k=>!isDeepStrictEqual(out[k],src[k]));
        log((bad.length?'MISMATCH '+bad.join(','):'OK')+' students='+(src.students||[]).length+' ms='+(Date.now()-started));
        return !bad.length;
      }catch(e){log('ERROR '+(e.code||'')+' '+String(e.message).replace(/: .*$/,''));return false}
    },
  };
}
module.exports={createShadow};
