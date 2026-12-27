const test=require('node:test'),assert=require('node:assert');
const core=require('../setia-core.js');
const ctx={access:'admin',students:[],staff:[],holders:{from:'1405/07/01',to:'1405/10/06',net:1000000,assigned:80,unassigned:20,unassignedShare:200000,list:[
 {name:'علی رضایی',firstName:'علی',lastName:'رضایی',pct:50,share:500000,drawn:100000,remaining:400000,nationalId:'0012345679',draws:[{date:'1405/08/10',amount:100000,doc:12,account:'بانک ملی'}]},
 {name:'مریم محمدی',firstName:'مریم',lastName:'محمدی',pct:30,share:300000,drawn:0,remaining:300000,draws:[]}]}};
const ask=q=>core.analyze(q,ctx,[]);
test('setia answers shareholder data questions',()=>{
 assert.match(ask('سهامداران مدرسه چه کسانی هستند؟'),/علی رضایی[\s\S]*مریم محمدی/);
 assert.match(ask('برداشت علی الحساب رضایی چقدر است؟'),/بانک ملی/);
 assert.doesNotMatch(ask('سهم از سود مریم محمدی'),/علی رضایی/);
 assert.match(ask('کدام سهامدار بدهکار است'),/هیچ سهامداری/);
 assert.match(ask('کد ملی سهامداران'),/۰۰۱۲۳۴۵۶۷۹/);
 assert.doesNotMatch(core.analyze('کد ملی سهامداران',{...ctx,access:'user'},[]),/۰۰۱۲/);
});
test('setia answers shareholder how-to questions',()=>{
 assert.match(ask('چطور سهامدار جدید ثبت کنم؟'),/ثبت سهامدار جدید/);
 assert.match(ask('چرا سهامدار حذف نمیشه'),/حذف سهامدار/);
 assert.match(ask('سود سهام چطور محاسبه میشه'),/درآمد خالص دوره ×/);
 assert.match(ask('گزارش تقسیم سود را چطور چاپ کنم'),/چاپ گزارش/);
 assert.strictEqual(core.reportIntent('گزارش تقسیم سود',ctx),null);
});
