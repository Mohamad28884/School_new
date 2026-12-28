'use strict';
const {DatabaseSync}=require('node:sqlite'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const store=require('../data/store.cjs'),school=require('./synthetic-school.cjs');
for(const n of [10000,100000]){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sy-')),db=new DatabaseSync(path.join(dir,'a.sqlite'));
  db.exec('PRAGMA journal_mode=WAL');
  const r=store.open(db),S=Object.assign(school(n),{fees:[],jr:[]});r.saveAll(S);
  const times=[];for(let i=0;i<3;i++){S.students[i].phone='x'+i;const t=Date.now();r.saveAll(S);times.push(Date.now()-t)}
  console.log(n,'save one edit, ms:',times);db.close();fs.rmSync(dir,{recursive:true,force:true});
}
