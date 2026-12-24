const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ui = html.split('<style id="ui-unification-v290">')[1]?.split('</style>')[0] || '';
const mobile = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');

test('2.9.1 UI: mobile student/class counts stay side by side', () => {
  assert.ok(ui.includes('flex-direction:row!important'));
  assert.ok(ui.includes('grid-column:1/-1!important'));
  assert.ok(html.includes('class="kp-pop-stat"'));
});

test('2.9.1 UI: debt actions, student/staff save-cancel buttons, and every button have keyboard feedback', () => {
  for (const selector of ['button:not(:disabled):active', 'button[data-a="rcvauto"]', 'button[data-a="debtedit"]', 'button[data-a="pfile"]', '.fm-modal .fm-foot #mok', '.fm-modal .fm-foot #mno']) assert.ok(ui.includes(selector), selector);
});

test('2.9.1 UI: green/red transaction LEDs, payroll tabs, and restrained report title accents', () => {
  for (const selector of ['#t_tx .sgm>button.g.on', '#t_tx .sgm>button.r.on', '#s_pay details.pay-acc>summary', '[data-pp="ins"]', '[data-pp="tax"]', '[data-a="rtab"]', '--r-accent']) assert.ok(ui.includes(selector), selector);
  assert.ok(mobile.includes('<style id="ui-unification-v290">'));
  assert.ok(mobile.includes('flex-direction:row!important'));
});

test('2.9.1 UI: internal tab spacing is compact on every platform and inline fields have a safe text inset', () => {
  for (const rule of ['.sgm', '.pay-tabs', '.staff-tabs', '.acc-tabs', '#t_stu .seg', 'gap:4px!important', 'gap:3px!important', 'min-width:160px!important', 'padding-inline:12px!important', 'padding-left:36px!important']) assert.ok(ui.includes(rule), rule);
  assert.ok(mobile.includes('gap:4px!important'));
});

test('2.9.1 UI: settings, payroll and student controls keep their backgrounds with distinct muted right accents', () => {
  for (const rule of ['#t_set details.settings-group>summary.st', '#payGroup>summary.st', '#s_pay .pay-tabs button:nth-child(1)', '[data-pp="monthly"]>summary', '#t_stu .stu-controls>.stu-parent:nth-of-type(1)', 'border-right:3px solid #b6ddc4!important', 'border-right:3px solid #b9d8e8!important', 'border-right:3px solid #ecd8a9!important', 'border-right:3px solid #eac3b8!important', 'border-right:3px solid #d1c5e7!important']) assert.ok(ui.includes(rule), rule);
  assert.ok(mobile.includes('#t_stu .stu-controls>.stu-parent:nth-of-type(1)'));
});

test('2.9.1 UI: dashboard class roster button stays pinned to the physical left edge', () => {
  assert.ok(ui.includes('#t_dash .cc2 .cr2 .wb'));
  assert.ok(ui.includes('margin-right:auto!important'));
  assert.ok(ui.includes('margin-inline-start:0!important'));
  assert.ok(mobile.includes('margin-right:auto!important'));
});
