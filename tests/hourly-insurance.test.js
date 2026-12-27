const test=require('node:test'),assert=require('node:assert');
const P=require('../payroll-core.js');
const items=[{id:'ei',title:'ei',type:'percent',value:7,base:'insured'},{id:'er',title:'er',type:'percent',value:20,base:'insured'},{id:'eu',title:'eu',type:'percent',value:3,base:'insured'},{id:'tax',title:'t',type:'percent',value:10,base:'gross'}];
const run=(more,emp)=>P.calculate(Object.assign({employee:Object.assign({salary:25000,salaryBasis:'hourly'},emp),year:1405,month:2,monthDays:31,hours:80,weeklyHours:20,items,selected:['ei','er','eu','tax']},more));
test('hourly insurance: from weekly hours (30 = full month), editable',()=>{
 const r=run();assert.equal(r.insuranceDays,20);assert.equal(r.workingDays,20);assert.equal(r.base,2000000);assert.equal(r.employeeInsurance,140000);assert.equal(r.employerInsurance,400000);assert.equal(r.unemploymentInsurance,60000);assert.equal(r.tax,0);assert.equal(r.net,1860000);
 assert.equal(run({weeklyHours:15}).insuranceDays,15);assert.equal(run({weeklyHours:30}).insuranceDays,31);assert.equal(run({weeklyHours:40}).insuranceDays,31);
 assert.ok(run({weeklyHours:''}).error);assert.equal(run({weeklyHours:'',insuranceDays:10}).insuranceDays,10);
 assert.equal(run({insuranceDays:'۱۲'}).insuranceDays,12);
 assert.ok(run({insuranceDays:32}).error);
});
test('hourly without insurance is unchanged',()=>{
 for(const r of [run({selected:[]}),run({},{insured:false})]){assert.equal(r.insuranceDays,0);assert.equal(r.employeeInsurance,0);assert.equal(r.net,2000000);assert.equal(r.workingDays,31)}
});
