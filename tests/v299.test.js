const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');
test('2.9.9 save() reaches the data key through HX, not a variable of another block',()=>{const line=html.split('\n').find(l=>l.startsWith('const save=()=>'));assert.ok(line.includes('HX.dataKey()'));assert.ok(!/\bRAW\b/.test(line));assert.match(html,/H\.dataKey=\(\)=>RAW\?b64\(RAW\):''/)});
