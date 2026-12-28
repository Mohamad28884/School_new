'use strict';
/* دادهٔ مصنوعی تکرارپذیر */
module.exports=function school(n){
  const grades=[1,2,3,4,5,6].map(i=>({id:'g'+i,st:'p',name:'پایه '+i}));
  const classes=[];for(let i=0;i<Math.max(6,Math.ceil(n/30));i++)classes.push({id:'c'+i,gid:'g'+(i%6+1),name:'کلاس '+(i+1)});
  const F=['علی','زهرا','محمد','فاطمه','رضا','مریم'],L=['احمدی','کریمی','رضایی','موسوی','کاظمی','محمدی','صادقی'];
  const students=Array.from({length:n},(_,i)=>{const fn=F[i%F.length],ln=L[i%L.length];return {id:'s'+i,fn,ln,name:fn+' '+ln,father:F[(i+2)%F.length],gender:i%2?'دختر':'پسر',nid:String(1000000000+i),sn:String(50000+i),bd:'1394/05/12',phone:'0912'+String(1000000+i),addr:'تهران، خیابان نمونه',cid:classes[i%classes.length].id}});
  return {year:'1405-1406',stages:['p'],stN:{},grades,classes,students};
};
