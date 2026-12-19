// Realistic synthetic context in the exact shape produced by setiaContext()
function J(offsetDays){ // Jalali-ish date string relative to 1405/03/10 (good enough for tests)
  const base=Date.UTC(2026,5,1); const d=new Date(base+offsetDays*864e5);
  const p=new Intl.DateTimeFormat('en-u-ca-persian-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(d).reduce((a,q)=>(a[q.type]=q.value,a),{});
  return String(p.year).replace(/\D/g,'')+'/'+p.month.padStart(2,'0')+'/'+p.day.padStart(2,'0');
}
const first=['علی','محمد','حسین','رضا','سارا','مریم','زهرا','فاطمه','امیر','مهدی','نرگس','هانیه','پارسا','آرین','یاسمن','کیان','ستایش','بهراد','نیلوفر','امین','سینا','دانیال','الهام','ریحانه','پوریا','آرمان','مهسا','کوثر','احسان','سروش'];
const last=['رضایی','کریمی','احمدی','حسینی','موسوی','مرادی','جعفری','نوری','صادقی','قاسمی'];
const classes=['پایه اول - کلاس ۱','پایه اول - کلاس ۲','پایه دوم - کلاس ۱'];
const students=[];
for(let i=0;i<30;i++){
  const cls=classes[i%3]; const total=40000000+(i%4)*10000000; const paidShare=[0,0.25,0.5,1][i%4];
  const paid=total*paidShare, rem=total-paid;
  const inst=[0,1,2,3].map(k=>({label:'قسط '+(k+1),amount:total/4,paid:Math.min(total/4,Math.max(0,paid-k*total/4)),remaining:Math.max(0,total/4-Math.max(0,paid-k*total/4)),due:J(-60+k*45),payments:[]}));
  const overdue=inst.filter(x=>x.remaining>0&&x.due<J(0)).reduce((a,x)=>a+x.remaining,0);
  students.push({student:first[i]+' '+last[i%10],class:cls,gender:i%2?'زن':'مرد',father:'پدر '+last[i%10],studentNo:String(100+i),birthDate:'1395/01/01',hasPhone:i%7!==0,assessed:total,paid,remaining:rem,overdue,dues:[{category:'شهریه',type:'شهریه',assessed:total,paid,remaining:rem,installments:inst}]});
}
const ctx={school:'دبستان نمونه',schoolYear:'1405-1406',today:J(0),
 summary:{studentCount:30,classCount:3,gradeCount:2,staffCount:3,activeStaffCount:3,totalAssessed:students.reduce((a,x)=>a+x.assessed,0),totalCollected:students.reduce((a,x)=>a+x.paid,0),totalOutstanding:students.reduce((a,x)=>a+x.remaining,0),totalOverdue:students.reduce((a,x)=>a+x.overdue,0),totalExpenses:35000000},
 students,payments:[{date:J(-20),amount:10000000,method:'نقد',category:'شهریه',student:students[1].student,class:students[1].class,installment:'قسط 1',refund:false}],
 expenses:[{date:J(-30),category:'برق',amount:5000000},{date:J(-10),category:'حقوق',amount:30000000,employee:'مریم حسینی',payroll:{netPaid:30000000}}],
 expensesByCategory:{'برق':5000000,'حقوق':30000000},expensesByMonth:{'1405/02':5000000,'1405/03':30000000},incomeByCategory:{'شهریه':10000000},incomeByMonth:{'1405/02':10000000},
 staff:[{name:'مریم حسینی',position:'معلم',active:true,baseSalary:90000000},{name:'احمد کریمی',position:'مدیر',active:true,baseSalary:120000000},{name:'زهره نوری',position:'خدمتگزار',active:true,baseSalary:70000000}],
 classes:classes.map((c,i)=>({name:c,grade:'پایه '+(i<2?'اول':'دوم'),stage:'ابتدایی',studentCount:10})),
 accounts:[{name:'صندوق مدرسه',type:'cash',balance:12000000},{name:'بانک',type:'bank',balance:250000000}],
 payroll:[{employee:'مریم حسینی',year:1405,month:2,gross:95000000,net:80000000,status:'paid'}],pending:[{title:'قبض آب',amount:1500000,date:J(-2)}]};
module.exports=ctx;
