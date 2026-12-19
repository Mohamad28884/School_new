const test=require('node:test'),assert=require('node:assert'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
test('bulk import: every helper used by impAnalyze is defined',()=>{
  for(const n of ['findGrade','cKey','parseBd'])assert.match(html,new RegExp('(function\\s+'+n+'\\b|const\\s[^;]*\\b'+n+'=)'),n+' must be defined');
});
test('bulk import: check button never closes the dialog before the preview succeeds',()=>{
  assert.match(html,/impPreview\(rows\);o\.remove\(\)/);
});
test('bulk import template: grade dropdown is on column G',()=>{
  assert.match(html,/sq:'G2:G50000'/);
});
