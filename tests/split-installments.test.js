const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
test('installment split divides only the unpaid remainder and never compares a new installment to the paid amount',()=>{
  assert.ok(!html.includes('مبلغ هر قسط نمی‌تواند از مبلغ پرداخت‌شده کمتر باشد'));
  assert.match(html,/function splitDlg\(fid\)\{const f=S\.fees\.find\(x=>x\.id===fid\),tot=poolOf\(f\)/);
  assert.match(html,/Math\.floor\(pool\/n\)<1/);
});
