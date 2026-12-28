const test=require('node:test'),assert=require('node:assert');
const S=require('../setia-core.js');
const mk=(c,rem,n)=>({student:'نگار محمدی',class:c,father:'پدر'+n,studentNo:String(n),assessed:rem,paid:0,remaining:rem,overdue:rem,dues:[]});
const ctx={students:[mk('پایه دوم - کلاس 201',1000,1),mk('پایه پنجم - کلاس 501',2000,2),mk('پایه پنجم - کلاس 501',3000,3),mk('پایه چهارم - کلاس 401',4000,4)],staff:[],today:'1405/10/05'};
const chat=(...qs)=>{const h=[];let a;for(const q of qs){a=S.analyze(q,ctx,h.slice());h.push({role:'user',text:q},{role:'bot',text:a})}return a};
const one=(a,c)=>{assert.match(a,/پروندهٔ مالی نگار محمدی/);assert.ok(a.includes(c),a)};
test('2.9.5 namesakes are listed with row numbers and balances',()=>{const a=chat('نگار محمدی');assert.match(a,/۴\. نگار محمدی/);assert.match(a,/مانده/);assert.match(a,/نام پدر: پدر2/)});
test('2.9.5 name plus class narrows the match',()=>{one(chat('نگار محمدی کلاس 401'),'401');one(chat('نگار محمدی پایه چهارم'),'401');assert.match(chat('نگار محمدی کلاس 501'),/۲ پرونده/)});
test('2.9.5 a row number or class answers the list',()=>{one(chat('نگار محمدی','۴'),'401');one(chat('نگار محمدی','کلاس 201'),'201');one(chat('نگار محمدی','401'),'401');assert.match(chat('نگار محمدی','کلاس 501','۲'),/۳[,٬]۰۰۰/)});
