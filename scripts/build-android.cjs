// One command for the Android APK:  npm run build:android   (debug APK)   |   npm run build:android -- --release
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const root = path.join(__dirname, '..');
const win = process.platform === 'win32';

function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd: cwd || root, stdio: 'inherit', shell: win });
  if (r.status !== 0) { console.error('\nFailed: ' + cmd + ' ' + args.join(' ')); process.exit(r.status || 1); }
}

run('node', ['prepare-mobile.cjs']);                 // web assets (read-only phone edition) -> www/
run('npx', ['cap', 'sync', 'android']);              // copy www/ + register plugins in the Android project
const gradle = path.join(root, 'android', win ? 'gradlew.bat' : 'gradlew');
if (!win) { try { fs.chmodSync(gradle, 0o755); } catch (_) {} }
const release = process.argv.includes('--release');
run(gradle, [release ? 'assembleRelease' : 'assembleDebug'], path.join(root, 'android'));

const dir = path.join(root, 'android', 'app', 'build', 'outputs', 'apk', release ? 'release' : 'debug');
const apks = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.apk')) : [];
console.log('\nAPK: ' + (apks.length ? apks.map(f => path.join(dir, f)).join('\n     ') : dir + ' (not found)'));
