const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.join(__dirname,'..');
const mobile=fs.readFileSync(path.join(root,'www','index.html'),'utf8');
test('mobile build keeps the reports tab and report selector',()=>{
  assert.match(mobile,/<button[^>]*data-tb="reports"/);
  assert.match(mobile,/id="t_reports"/);
  assert.match(mobile,/id="rtsel"/);
});
test('mobile build is synced with main offline AI and payroll modules',()=>{
  assert.equal(fs.readFileSync(path.join(root,'www','setia-core.js'),'utf8'),fs.readFileSync(path.join(root,'setia-core.js'),'utf8'));
  assert.equal(fs.readFileSync(path.join(root,'www','payroll-core.js'),'utf8'),fs.readFileSync(path.join(root,'payroll-core.js'),'utf8'));
  assert.match(mobile,/APP_VER='2\.9\.3'/);
  assert.match(mobile,/ui-polish-v181/);
});

test('new navigation titles and updated form contrast are present in mobile build',()=>{
  assert.match(mobile,/>داشبورد</);
  assert.match(mobile,/مدیریت دانش‌آموزان/);
  assert.match(mobile,/مدیریت کارکنان/);
  assert.match(mobile,/id="fm-forms-v198"/);
  assert.match(mobile,/background-color:#f9fcfa!important/);
  assert.match(mobile,/\.fm-modal \.fm-top\{[^}]*padding:9px/);
});

test('mobile build omits the Windows-only license activation module but keeps account management',()=>{
  assert.doesNotMatch(mobile,/id="licenseGroup"/);
  assert.match(mobile,/id="accountsGroup"/);
});

test('mobile build is the read-only phone edition, set by one build-time flag',()=>{
  assert.match(mobile,/<head[^>]*><script>window\.SCHOOLYAR_EDITION='mobile';<\/script>/);
  const main=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.doesNotMatch(main,/<head[^>]*><script>window\.SCHOOLYAR_EDITION/);
  assert.match(mobile,/RO_BLOCK=new Set\(\[/);
  ['cartok','cartdel','pay','refund','sadd','fadd2','bk'].forEach(a=>assert.ok(mobile.includes("'"+a+"'"),a));
});
test('mobile edition shows exactly the five agreed menus',()=>{
  assert.match(mobile,/data-tb="stu"\],html\[data-edition="mobile"\] \.bn button\[data-tb="tx"\]/);
  assert.match(mobile,/button\[data-tb="bale"\]\{display:flex!important\}/);
  assert.match(mobile,/id="cartGroup"/);
  assert.match(mobile,/id="notifGroup"/);
});
test('exit button works on every platform and the old ticker is gone',()=>{
  assert.match(mobile,/H\.exitApp=/);
  assert.match(mobile,/Plugins&&pl\.App|pl\.App\.exitApp/);
  assert.doesNotMatch(mobile,/function ticker\(|hxtkw|const ADS=/);
});

test('one package: versions agree and every build target has a script', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '2.9.3');
  const gradle = fs.readFileSync(path.join(root, 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, new RegExp('versionName "' + pkg.version.replace(/\./g, '\\.') + '"'));
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), new RegExp('نسخه ' + pkg.version.replace(/\./g, '\\.')));
  ['build:win', 'build:android'].forEach(k => assert.ok(pkg.scripts[k], k));
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /madrasehyar-v102/);
});

test('packaged Windows app includes every local module the main process requires', () => {
  const builder = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8');
  const main = fs.readFileSync(path.join(root, 'electron-main.cjs'), 'utf8');
  for (const m of main.matchAll(/require\('\.\/([^']+)'\)/g)) assert.ok(builder.includes(m[1]), m[1] + ' must be listed in electron-builder.yml files');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  for (const m of server.matchAll(/require\('\.\/([^']+)'\)/g)) assert.ok(builder.includes(m[1].replace(/\.js$/, '')), m[1] + ' must be listed in electron-builder.yml files');
});

test('no image is shipped that nothing references (keeps the package small)', () => {
  const sources = ['index.html', 'sw.js', 'manifest.webmanifest', 'electron-builder.yml', 'prepare-mobile.cjs', 'capacitor.config.json']
    .map(f => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
  fs.readdirSync(root).filter(f => /\.(png|jpe?g|webp|gif|ico)$/i.test(f)).forEach(f => assert.ok(sources.includes(f), f + ' is not referenced anywhere'));
  const dup = new Map();
  fs.readdirSync(root).filter(f => /\.(png|jpe?g|webp|ico)$/i.test(f)).forEach(f => {
    const key = require('node:crypto').createHash('sha1').update(fs.readFileSync(path.join(root, f))).digest('hex');
    assert.ok(!dup.has(key), f + ' duplicates ' + dup.get(key));
    dup.set(key, f);
  });
});

test('Android project uses the real logo, not the Capacitor default icon', () => {
  const res = path.join(root, 'android', 'app', 'src', 'main', 'res');
  const fg = fs.readFileSync(path.join(res, 'mipmap-xxxhdpi', 'ic_launcher_foreground.png'));
  assert.ok(fg.length > 5000, 'foreground icon should be the full-colour logo');
  assert.ok(fs.existsSync(path.join(res, 'drawable-xxxhdpi', 'ic_stat_schoolyar.png')));
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
  assert.equal(cfg.plugins.LocalNotifications.smallIcon, 'ic_stat_schoolyar');
});

test('installment receipt keeps its close button on every step', () => {
  const i = mobile.indexOf('function payFlow(s){'), j = mobile.indexOf('function payDlg(', i);
  const flow = mobile.slice(i, j);
  assert.match(flow, /const paint=h=>\{o\.firstChild\.innerHTML='<button type="button" class="mx"/);
  assert.doesNotMatch(flow, /o\.firstChild\.innerHTML='<h3>/, 'steps must go through paint() so ✕ is never wiped');
});

test('all buttons share the approved teal gradient; form headers use a multi-colour spectrum', () => {
  assert.match(mobile, /id="btn-theme-v200"/);
  assert.match(mobile, /--bt-a:#388170;--bt-b:#367a79;--bt-c:#4aa2ac;--bt-d:#62d0d3/);
  assert.match(mobile, /\.fm-modal \.fm-top\{background:linear-gradient\(100deg,#2f8f6a 0%,#2c9a8d 24%,#3fb3c2 48%,#5a9fe6 72%,#8a7be8 100%\)/);
});

test('every Capacitor package the Android project needs is a declared dependency', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const deps = Object.assign({}, pkg.dependencies, pkg.devDependencies);
  ['@capacitor/core', '@capacitor/android', '@capacitor/cli', '@capacitor/app', '@capacitor/local-notifications'].forEach(d => assert.ok(deps[d], d + ' missing from package.json'));
  const settings = fs.readFileSync(path.join(root, 'android', 'capacitor.settings.gradle'), 'utf8');
  for (const m of settings.matchAll(/node_modules\/(@capacitor\/[a-z-]+)/g)) assert.ok(deps[m[1]], m[1] + ' is referenced by the Android project but not declared');
});
