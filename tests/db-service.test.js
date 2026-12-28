const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch(_){}
const skip=!DatabaseSync&&'node:sqlite is not available';
const school=require('../tools/synthetic-school.cjs');
const data=()=>Object.assign(school(50),{fees:[],jr:[]});
const setup=()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sy-')),file=path.join(dir,'app.db');
  return {dir,file,svc:require('../data/db-service.cjs').createService({Database:DatabaseSync,file})}};
const key=Buffer.alloc(32,7);

test('service: migrate, save, reopen',{skip},()=>{
  const {dir,svc}=setup(),S=data();svc.migrate(S,key);S.students[0].phone='1';svc.save(S);svc.close();
  assert.throws(()=>svc.save(S),/locked/);
  assert.deepStrictEqual(svc.load(key),S);svc.close();fs.rmSync(dir,{recursive:true,force:true});
});
test('service: failed migration leaves no database file',{skip},()=>{
  const {dir,svc}=setup(),S=data();S.classes[0].unknown=1;
  assert.throws(()=>svc.migrate(S,key),{code:'MISMATCH'});
  assert.deepStrictEqual(fs.readdirSync(dir),[]);fs.rmSync(dir,{recursive:true,force:true});
});
