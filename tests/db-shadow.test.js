const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
let DatabaseSync;try{({DatabaseSync}=require('node:sqlite'))}catch(_){}
const skip=!DatabaseSync&&'node:sqlite is not available';
const school=require('../tools/synthetic-school.cjs');
test('shadow: saves, verifies, logs and never throws',{skip},()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sy-')),key=Buffer.alloc(32,3);
  const sh=require('../data/shadow.cjs').createShadow({Database:DatabaseSync,dir});
  const S=Object.assign(school(30),{fees:[],jr:[]});
  assert.strictEqual(sh.save(S,key),true);S.students[0].phone='1';assert.strictEqual(sh.save(S,key),true);
  S.classes[0].unknown=1;assert.strictEqual(sh.save(S,key),false);
  const log=fs.readFileSync(path.join(dir,'schoolyar-shadow.log'),'utf8');
  assert.match(log,/OK students=30/);assert.match(log,/MISMATCH classes/);assert.ok(!log.includes('09121000000'));
  sh.close();fs.rmSync(dir,{recursive:true,force:true});
});
