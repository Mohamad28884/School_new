'use strict';
/* کلید پایگاه داده از «کلید اصلی» خود برنامه (RAW) ساخته می‌شود؛ هیچ وابستگی به ویندوز ندارد.
   RAW با تغییر رمز عوض نمی‌شود (rekey آن را دوباره قفل می‌کند) و کاربران و کد بازیابی به همان می‌رسند. */
const {hkdfSync}=require('node:crypto');
function dbKey(master){
  if(!master||master.length!==32)throw new Error('master key must be 32 bytes');
  return Buffer.from(hkdfSync('sha256',master,Buffer.alloc(0),'madreseyar-db-v1',32)).toString('hex');
}
module.exports={dbKey};
