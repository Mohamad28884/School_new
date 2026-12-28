'use strict';
const {DatabaseSync}=require('node:sqlite'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {open}=require('../data/students-repository.cjs'),school=require('./synthetic-school.cjs');
const ms=f=>{const t=process.hrtime.bigint();f();return +(Number(process.hrtime.bigint()-t)/1e6).toFixed(1)};
for(const n of [10000,50000,100000]){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sy-')),db=new DatabaseSync(path.join(dir,'a.sqlite')),repo=open(db),S=school(n);
  console.log(n,{import:ms(()=>repo.importSnapshot(S)),firstPage:ms(()=>repo.list()),searchRare:ms(()=>repo.list({q:String(1000000000+n-1)})),searchNone:ms(()=>repo.list({q:'ناموجود'})),
    editOne:ms(()=>repo.update('s5',{phone:'09120000000'})),countByClass:ms(()=>repo.countByClass()),oldCloneWholeS:ms(()=>JSON.parse(JSON.stringify(S)))});
  db.close();fs.rmSync(dir,{recursive:true,force:true});
}
