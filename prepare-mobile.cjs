const fs=require('node:fs');
const path=require('node:path');
const root=__dirname, outArg=(process.argv.find(a=>a.startsWith('--out='))||'').slice(6), out=path.resolve(root,outArg||'www');
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
const assets=['index.html','accounting-core.js','accounting-ext.js','setia-guide.js','setia-core.js','payroll-core.js','setia-symbol.png','sw.js','manifest.webmanifest','Vazirmatn.woff2','brand-logo.png','header-logo.png','icon-192.png','icon-512.png','apple-touch-icon.png'];
function removeTagById(html,id,tagName){
 const start=html.indexOf(`id="${id}"`);if(start<0)return html;
 const tagStart=html.lastIndexOf('<',start);let depth=0,pos=tagStart;
 const openRe=new RegExp(`<${tagName}(\\s|>)`,'ig'),closeRe=new RegExp(`</${tagName}\\s*>`,'ig');
 openRe.lastIndex=tagStart;closeRe.lastIndex=tagStart;
 while(pos<html.length){openRe.lastIndex=pos;closeRe.lastIndex=pos;const a=openRe.exec(html),b=closeRe.exec(html);if(a&&(!b||a.index<b.index)){depth++;pos=openRe.lastIndex;continue}if(b){depth--;pos=closeRe.lastIndex;if(depth===0)return html.slice(0,tagStart)+html.slice(pos);continue}break}
 return html;
}
function removeElementById(html,id){
 const start=html.indexOf(`id="${id}"`);if(start<0)return html;
 const tagStart=html.lastIndexOf('<',start);const tag=html.slice(tagStart,html.indexOf('>',tagStart)+1);
 if(!tag.startsWith('<div'))return html;
 let depth=0,pos=tagStart;
 while(pos<html.length){const open=html.indexOf('<div',pos),close=html.indexOf('</div>',pos);
  if(open!==-1&&open<close){depth++;pos=open+4;continue}
  if(close!==-1){depth--;pos=close+6;if(depth===0)return html.slice(0,tagStart)+html.slice(pos);continue}
  break;
 }
 return html;
}
for(const name of assets){
 const from=path.join(root,name);if(!fs.existsSync(from))continue;
 if(name==='index.html'){
  let html=fs.readFileSync(from,'utf8');
  html=removeTagById(html,'licenseGroup','details');
  // Mobile edition: same code and calculations as Windows, switched to the read-only phone edition by one build-time flag.
  if(!/<head[^>]*>/i.test(html))throw new Error('index.html has no <head>');
  html=html.replace(/<head([^>]*)>/i,'<head$1><script>window.SCHOOLYAR_EDITION=\'mobile\';</script>');
  fs.writeFileSync(path.join(out,name),html);
 }else fs.copyFileSync(from,path.join(out,name));
}
const iconDir=path.join(root,'windows-icons');if(fs.existsSync(iconDir))fs.cpSync(iconDir,path.join(out,'windows-icons'),{recursive:true});
console.log('Mobile/web (read-only) edition prepared in '+path.relative(root,out)+' from the current main version.');
