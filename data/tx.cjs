'use strict';
/* تراکنش تودرتو با SAVEPOINT؛ چند مخزن روی یک اتصال می‌توانند یک عملیات اتمیک بسازند. */
let n=0;
module.exports=(db,fn)=>{const s='sp'+(++n);db.exec('SAVEPOINT '+s);
  try{const r=fn();db.exec('RELEASE '+s);return r}catch(e){db.exec('ROLLBACK TO '+s);db.exec('RELEASE '+s);throw e}};
