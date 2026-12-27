const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../payroll-core.js');
test('hourly wage = hours × rate',()=>{const r=P.calculate({employee:{salary:50000,salaryBasis:'hourly'},year:1405,month:10,monthDays:30,workingDays:30,hours:'۲۰',items:[],selected:[]});assert.equal(r.base,1000000);assert.equal(r.net,1000000);assert.ok(P.calculate({employee:{salary:1,salaryBasis:'hourly'},year:1405,month:10,monthDays:30,workingDays:30,items:[]}).error)});
test('shareholder shares minus draws',()=>{const [a]=P.shares([{id:'a',pct:40}],1000000,[{holder:'a',amount:150000},{holder:'b',amount:9}]);assert.equal(a.share,400000);assert.equal(a.remaining,250000)});
