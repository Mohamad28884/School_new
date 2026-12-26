const { app, BrowserWindow, ipcMain, Menu, shell, screen, dialog } = require('electron');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const os = require('node:os');
const fs = require('node:fs');
const { fork } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');
/* Offline start-up: Chromium would otherwise try system proxy auto-detection (WPAD) and background network probes before the first page.
   The app only talks to its own local server, so both are switched off. */
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
let backend, win, cachedHardwareId=null, quitting=false;
const REG_KEY='HKCU\\Software\\Schoolyar';
function readRegistryValue(name){try{const out=execFileSync('reg',['query',REG_KEY,'/v',name],{encoding:'utf8',timeout:3000,windowsHide:true});const m=out.match(new RegExp(name+'\\s+REG_SZ\\s+(\\d+)','i'));return m?Number(m[1]):0}catch(_){return 0}}
function writeRegistryValue(name,value){try{execFileSync('reg',['add',REG_KEY,'/v',name,'/t','REG_SZ','/d',String(value),'/f'],{stdio:'ignore',timeout:3000,windowsHide:true})}catch(_){}}
function readRegistryText(name){try{const out=execFileSync('reg',['query',REG_KEY,'/v',name],{encoding:'utf8',timeout:3000,windowsHide:true});const m=out.match(new RegExp('\\s'+name+'\\s+REG_SZ\\s+(\\S+)','i'));return m?m[1]:''}catch(_){return ''}}
function readWmi(alias, property){try{const out=execFileSync('wmic',[alias,'get',property,'/value'],{encoding:'utf8',timeout:5000,windowsHide:true});const m=out.match(new RegExp('^'+property+'\\s*=\\s*(.+)$','im'));return m?m[1].trim():''}catch(_){return ''}}
function hardwareId(){if(cachedHardwareId!==null)return cachedHardwareId;if(process.platform!=='win32')return '';const values=[readWmi('baseboard','SerialNumber'),readWmi('bios','SerialNumber'),readWmi('csproduct','UUID'),readWmi('cpu','ProcessorId')].map(x=>String(x||'').trim()).filter(x=>x&&!/^(to be filled by o\.e\.m\.|default string|none|unknown|not specified|system serial number|0+)$/i.test(x));if(values.length<2){cachedHardwareId='';return cachedHardwareId}cachedHardwareId=crypto.createHash('sha256').update(values.join('|').toUpperCase()).digest('hex').slice(0,24).toUpperCase();return cachedHardwareId}
const lic=require('./license-core.cjs');
// ---- License state: signed copies in 3 places + file-time floor, so moving the system date back cannot revive an expired license.
function stateFiles(){const list=[path.join(app.getPath('userData'),'schoolyar-license.json')];const pd=process.env.ProgramData||process.env.ALLUSERSPROFILE;if(pd)list.push(path.join(pd,'SchoolyarState','s.dat'));return list}
function readCopy(f){try{const t=fs.readFileSync(f,'utf8').trim();if(!t)return null;if(t[0]==='{'){try{return JSON.parse(t)}catch(_){return t}}return t}catch(_){return null}}
function clockFloor(){let max=0;const take=p=>{try{const m=fs.statSync(p).mtimeMs;if(m>max)max=m}catch(_){}};[app.getPath('userData'),os.tmpdir()].forEach(d=>{take(d);try{fs.readdirSync(d).slice(0,300).forEach(n=>take(path.join(d,n)))}catch(_){}});const w=process.env.windir||process.env.SystemRoot;if(w){take(path.join(w,'Logs','CBS','CBS.log'));take(path.join(w,'Temp'))}return max}
let licenseWritten={seen:0,sig:''},licenseCache=null;
function persistLicense(s,force){const key=lic.stateKey(hardwareId()),stored=lic.toStored(s),sig=[stored.trialStart,stored.licenseCode,stored.lastNoticeDate].join('|');if(!force&&licenseWritten.sig===sig&&s.lastSeen-licenseWritten.seen<300000)return;const text=lic.seal(stored,key);stateFiles().forEach(f=>{try{fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,text,'utf8')}catch(_){}});writeRegistryValue('State',text);licenseWritten={seen:s.lastSeen,sig}}
function getState(fresh){const now=Date.now();if(!fresh&&licenseCache&&now-licenseCache.at<5000)return licenseCache.s;const key=lic.stateKey(hardwareId());const copies=stateFiles().map(readCopy).concat([readRegistryText('State')||null]);const s=lic.merge({copies,legacy:{trialStart:readRegistryValue('TrialStart'),lastSeen:readRegistryValue('LastSeen')},now,floor:clockFloor(),key});persistLicense(s,false);licenseCache={at:now,s};return s}
function publicLicenseState(){const s=getState(true),payload=s.licenseCode?verifyLicenseCode(s.licenseCode):null;return {trialStart:s.trialStart,trialEnd:s.trialEnd,lastSeen:s.lastSeen,effectiveNow:s.effectiveNow,lastNoticeDate:s.lastNoticeDate||'',clockRollback:s.rollback,rollback:s.rollback,tamper:s.tamper,trialActive:s.trialActive,licenseCode:s.licenseCode||'',status:lic.statusOf(s,!!payload)}}
function verifyLicenseCode(code){try{const p=String(code||'').trim().split('.');if(p.length!==2)return null;const payloadBytes=Buffer.from(p[0].replace(/-/g,'+').replace(/_/g,'/'),'base64'),sig=Buffer.from(p[1].replace(/-/g,'+').replace(/_/g,'/'),'base64'),payload=JSON.parse(payloadBytes.toString('utf8'));const key=crypto.createPublicKey({key:{"kty":"RSA","n":"tWJZ4TqwHMCc6p80QoHbtCFYHosh1uvgOTdDHsk0VjVoI-gCyWHJLPYG6iyOe1u2DaNrgPTryGrlQmKai3KmLHdS18CsFT0Bi3-PXzBuCZMoTittE4REC5f7sk-bYP2GktNHalHULXvn97QsFvnl0GBmgxNU5Z0qawbNl0b3QEQNu_Q7mAk6OIfN94JggbQiw87vsXnf8soLj5Y4Nw8Qfm9hwbms3BDcCS51lDVyDWRCCWoKuo0H9kxbIVxcdgQ7bLWbD4Ez77AVCJNpSJsx8jPz2vMtyXgu3kO5WDbTYve8vPIReX-2lVmma_6AtEihGkTMGaUcMnB4c0Rlyn7-yw","e":"AQAB"},format:'jwk'});if(!crypto.verify('RSA-SHA256',payloadBytes,key,sig))return null;if(payload.product!=='schoolyar'||payload.v!==1||String(payload.deviceId||'').toUpperCase()!==hardwareId())return null;const today=lic.localDay(getState().effectiveNow);if(!/^\d{4}-\d{2}-\d{2}$/.test(payload.from)||!/^\d{4}-\d{2}-\d{2}$/.test(payload.to)||payload.from>payload.to||today<payload.from||today>payload.to)return null;return payload}catch(_){return null}}
/* نسخهٔ موازی پایگاه رمزدار (آزمایشی). بارگذاری تنبل: خرابی درایور نباید برنامه را از کار بیندازد. */
let shadow=null,shadowNext=null;
function runShadow(){const job=shadowNext;shadowNext=null;if(!job)return;
  try{if(!shadow)shadow=require('./data/shadow.cjs').createShadow({Database:require('better-sqlite3-multiple-ciphers'),dir:app.getPath('userData')});shadow.save(job.data,job.key)}
  catch(e){try{fs.appendFileSync(path.join(app.getPath('userData'),'schoolyar-shadow.log'),new Date().toISOString()+' LOAD ERROR '+(e.code||e.name)+'\n')}catch(_){}}}
ipcMain.handle('schoolyar:shadow-save',(_e,data,key)=>{const k=Buffer.from(String(key||''),'base64');if(k.length!==32||!data)return false;
  const idle=!shadowNext;shadowNext={data,key:k};if(idle)setTimeout(runShadow,1500);return true});
ipcMain.handle('schoolyar:hardware-id',()=>hardwareId());
ipcMain.handle('schoolyar:quit',()=>{app.quit();return true});
// Voice typing: Electron has no Google speech service, so press Windows' built-in dictation shortcut (Win+H).
// It needs Windows 10 build 17763 (1809) or newer; the focused field in this window receives the text.
ipcMain.handle('schoolyar:dictation',()=>new Promise(resolve=>{
  if(process.platform!=='win32')return resolve({ok:false,reason:'not-windows'});
  const build=parseInt(String(os.release()).split('.')[2],10)||0;
  if(build<17763)return resolve({ok:false,reason:'old-windows'});
  const w=BrowserWindow.getAllWindows()[0];if(w){w.focus();w.webContents.focus()}
  const ps="Add-Type -Namespace W -Name K -MemberDefinition '[DllImport(\"user32.dll\")] public static extern void keybd_event(byte b,byte s,uint f,UIntPtr e);';"
   +"[W.K]::keybd_event(0x5B,0,0,[UIntPtr]::Zero);[W.K]::keybd_event(0x48,0,0,[UIntPtr]::Zero);Start-Sleep -Milliseconds 60;[W.K]::keybd_event(0x48,0,2,[UIntPtr]::Zero);[W.K]::keybd_event(0x5B,0,2,[UIntPtr]::Zero)";
  setTimeout(()=>{try{require('node:child_process').execFile('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand',Buffer.from(ps,'utf16le').toString('base64')],{windowsHide:true,timeout:8000},err=>resolve(err?{ok:false,reason:'failed'}:{ok:true}))}catch(_){resolve({ok:false,reason:'failed'})}},120);
}));

// Save any print preview as a PDF file (A4/A5 as shown in the preview) through a hidden window, so it works without a printer or the system print dialog.
ipcMain.handle('schoolyar:save-pdf', async (_, opts) => {
  try {
    const html = String((opts && opts.html) || ''); if (!html) return { ok: false, error: 'empty' };
    const size = (opts && opts.size) === 'A4' ? 'A4' : 'A5';
    const safe = String((opts && opts.name) || 'سند').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'سند';
    const parent = BrowserWindow.getAllWindows()[0];
    const pick = await dialog.showSaveDialog(parent, { title: 'ذخیره PDF', defaultPath: path.join(app.getPath('documents'), safe + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (pick.canceled || !pick.filePath) return { ok: false, canceled: true };
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    const tmp = path.join(os.tmpdir(), 'schoolyar-print-' + Date.now() + '.html');
    try {
      fs.writeFileSync(tmp, html, 'utf8');
      await w.loadFile(tmp);
      await new Promise(r => setTimeout(r, 400));
      const buf = await w.webContents.printToPDF({ pageSize: size, printBackground: true, preferCSSPageSize: true });
      fs.writeFileSync(pick.filePath, buf);
    } finally { w.destroy(); try { fs.unlinkSync(tmp); } catch (_) { /* temp file already gone */ } }
    return { ok: true, path: pick.filePath };
  } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
});
ipcMain.handle('schoolyar:refocus',()=>{const w=BrowserWindow.getAllWindows()[0];if(w){w.blur();w.focus();w.webContents.focus()}return true});
ipcMain.handle('schoolyar:license-state',()=>publicLicenseState());
ipcMain.handle('schoolyar:verify-license',(_,code)=>verifyLicenseCode(code));
ipcMain.handle('schoolyar:set-license-code',(_,code)=>{const payload=verifyLicenseCode(code);if(!payload)return false;const sysDay=lic.localDay(Date.now());if(sysDay<payload.from||sysDay>payload.to)return false;const s=getState(true);s.licenseCode=String(code||'').trim();s.lastSeen=Math.max(Date.now(),s.trialStart||0);licenseCache=null;persistLicense(s,true);return true});
ipcMain.handle('schoolyar:mark-license-notice',(_,day)=>{const s=getState(true);s.lastNoticeDate=String(day||'');persistLicense(s,true);return true});
const port = Number(process.env.PORT || 3187);
function deepLink(u){try{const x=new URL(u),id=x.pathname.replace(/^\//,'');if(/(^|\.)ble\.ir$/.test(x.hostname)&&id)return 'bale://resolve?domain='+encodeURIComponent(id);if(/(^|\.)eitaa\.com$/.test(x.hostname)&&id)return 'eitaa://resolve?domain='+encodeURIComponent(id)}catch(_){}return ''}
async function openExt(u){if(!/^(https?|mailto|tel):/i.test(u))return;const d='';if(d){try{await shell.openExternal(d);return}catch(_){}}try{await shell.openExternal(u)}catch(_){}}
function waitForServer(url, tries=60){return new Promise((resolve,reject)=>{let n=0;const tick=()=>{const req=http.get(url,res=>{res.resume();resolve()});req.on('error',()=>{if(++n>=tries)return reject(new Error('Setia local server did not start'));setTimeout(tick,250)});};tick()})}
async function createWindow(){
 const serverFile=app.isPackaged?path.join(process.resourcesPath,'app.asar.unpacked','server.js'):path.join(__dirname,'server.js');
 const dbPath=path.join(app.getPath('userData'),'schoolyar.sqlite');
 let restarts=0;
 const startBackend=()=>{backend=fork(serverFile,[],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',SETIA_WEB_ROOT:app.getAppPath(),SCHOOLYAR_DB_PATH:dbPath,SETIA_PROVIDER:process.env.SETIA_PROVIDER||'auto'},stdio:'inherit'});
   backend.on('exit',()=>{if(!quitting&&restarts++<5)setTimeout(startBackend,1000)})};
 startBackend();
 const wa=screen.getPrimaryDisplay().workAreaSize;
 win=new BrowserWindow({width:Math.max(900,wa.width),height:Math.max(650,wa.height),minWidth:900,minHeight:650,fullscreen:false,autoHideMenuBar:true,backgroundColor:'#C3D7CA',webPreferences:{preload:path.join(app.getAppPath(),'electron-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,devTools:!app.isPackaged}});
 win.maximize(); /* maximised, never full screen: the Windows title bar with minimise / maximise / close stays visible at all times */
 win.on('enter-full-screen',()=>{win.setFullScreen(false)});
 await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<body style="margin:0;display:grid;place-items:center;height:100vh;background:#C3D7CA;color:#14532d;font:700 20px Tahoma,Segoe UI,sans-serif;direction:rtl">در حال آماده‌سازی مدرسه‌یار…</body>'));
 setImmediate(()=>{try{hardwareId();getState(true)}catch(_){}}); /* warm the licence lookups while the server boots (they used to run after the window appeared) */
 await waitForServer(`http://127.0.0.1:${port}/api/setia/status`);
 await win.webContents.session.clearStorageData({storages:['serviceworkers','cachestorage']});
 await win.loadURL(`http://127.0.0.1:${port}`);
 win.webContents.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.key==='F11'){event.preventDefault();return}if(app.isPackaged&&((input.control&&input.shift&&input.key.toLowerCase()==='i')||input.key==='F12'))event.preventDefault()});
 win.removeMenu();win.setMenuBarVisibility(false);
 win.webContents.setWindowOpenHandler(({url})=>{openExt(url);return {action:'deny'}});
 win.webContents.on('will-navigate',(e,url)=>{if(!url.startsWith('http://127.0.0.1:'+port)){e.preventDefault();openExt(url)}});
 win.on('closed',()=>win=null);
}
/* A second copy would share the first one's save service and lose it when the first is closed, so only one copy may run. */
if(!app.requestSingleInstanceLock())app.quit();
else{
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.show();win.focus()}});
  app.whenReady().then(()=>{Menu.setApplicationMenu(null);return createWindow()}).catch(err=>{console.error(err);app.quit()});
}
app.on('window-all-closed',()=>{quitting=true;if(backend)backend.kill();if(process.platform!=='darwin')app.quit()});
app.on('before-quit',()=>{quitting=true;if(backend)backend.kill()});
