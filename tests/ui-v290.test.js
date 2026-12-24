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

test('2.9.3 UI: dashboard gets cool glass surfaces and distinct muted grade accents without layout rules', () => {
  const marker = 'Reference-inspired dashboard surfaces';
  assert.ok(ui.includes(marker));
  const dashboard = ui.split(marker)[1] || '';
  for (const rule of ['#t_dash{background:linear-gradient', '#t_dash .ttl{background:linear-gradient', '#t_dash details.gd:nth-of-type(2)', '#t_dash details.gd:nth-of-type(6)', '--gd-accent', 'details.gd[open]>summary']) assert.ok(dashboard.includes(rule), rule);
  for (const rule of ['Second reference pass', '--rf-halo:#D6E6DA', '--rf-disc:#F1F3F0', '--rf-arrow:#155F4D', '--kp-tint:#eaf8ef', 'kp-due>b{color:#236895', 'details.gd{border-color:#cbdde4']) assert.ok(dashboard.includes(rule), rule);
  for (const property of ['padding:', 'margin:', 'width:', 'height:', 'gap:', 'grid-', 'flex-']) assert.ok(!dashboard.includes(property), `unexpected layout change: ${property}`);
  assert.ok(dashboard.includes('details.gd>summary:active{transform:translateY(2px)'));
  assert.ok(mobile.includes(marker));
});

test('2.9.1 UI: dashboard class roster button stays pinned to the physical left edge', () => {
  assert.ok(ui.includes('#t_dash .cc2 .cr2 .wb'));
  assert.ok(ui.includes('margin-right:auto!important'));
  assert.ok(ui.includes('margin-inline-start:0!important'));
  assert.ok(mobile.includes('margin-right:auto!important'));
});

test('2.9.3 UI: settings and payroll tabs match student-control geometry, colors and relief', () => {
  const marker = 'Settings and payroll accordion tabs';
  const tabs = ui.split(marker)[1]?.split('Reference-inspired dashboard surfaces')[0] || '';
  for (const rule of ['#t_set details.settings-group>summary.st', '#t_set #payGroup>summary.st', '#s_pay details.pay-acc>summary.st', '#t_pay details.pay-acc>summary.st', 'width:calc(100% + 24px)!important', 'min-height:54px!important', 'width:32px!important;height:32px!important', 'margin:0 -12px!important', 'padding:11px 14px!important', 'text-align:right!important', 'direction:rtl!important']) assert.ok(tabs.includes(rule), rule);
  const arrowMatch = html.split('<style id="accordion-tab-chevron-student-match">')[1]?.split('</style>')[0] || '';
  for (const rule of ['#t_set details.settings-group>summary.st>.dues-chevron', 'width:32px!important;height:32px!important', 'border:0!important', 'background-color:var(--rf-disc,#F1F3F0)!important', 'background-image:var(--rf-chev)!important', 'background-size:62%!important', 'box-shadow:0 0 0 7px var(--rf-halo,#D6E6DA)!important', 'details.settings-group[open]>summary.st>.dues-chevron', 'details.pay-acc[open]>summary.st>.dues-chevron{transform:rotate(180deg)!important']) assert.ok(arrowMatch.includes(rule), rule);
  assert.ok(mobile.includes('id="accordion-tab-chevron-student-match"'));
  const parity = html.split('<style id="settings-payroll-student-control-parity">')[1]?.split('</style>')[0] || '';
  for (const rule of ['margin:9px 0!important', 'min-height:54px!important', 'font-family:Vazirmatn,Tahoma,sans-serif!important', 'line-height:1.75!important', 'border-radius:10px!important', 'background:var(--rf-inner,#e9efe5)!important', '0 4px 0 rgba(44,72,56,.22),0 6px 10px rgba(34,56,45,.12)!important', 'nth-of-type(5n+1)>summary.st{border-right-color:#b6ddc4!important', 'nth-of-type(5n+2)>summary.st{border-right-color:#b9d8e8!important', 'nth-of-type(5n+3)>summary.st', 'border-right-color:#ecd8a9!important', 'nth-of-type(5n+4)>summary.st{border-right-color:#eac3b8!important', 'nth-of-type(5n+5)>summary.st{border-right-color:#d1c5e7!important', 'data-pp="ins"]>summary.st{border-right-color:#ecd8a9!important', 'translateY(3px)!important']) assert.ok(parity.includes(rule), rule);
  assert.ok(!parity.includes('color-mix('), 'the final student-parity surface must not add an accent wash');
  assert.ok(mobile.includes('id="settings-payroll-student-control-parity"'));
});

test('2.9.3 UI: every login keypad key has a green ring and glass press feedback without geometry changes', () => {
  const ring = html.split('<style id="login-keypad-green-ring">')[1]?.split('</style>')[0] || '';
  assert.ok(ring.includes('.hxo.hxlg .pgrid button{'));
  assert.ok(ring.includes('.hxo.hxlg .pgrid button.pt{'));
  assert.ok(ring.includes('border:1px solid #2FB7B8!important'));
  assert.ok(ring.includes('0 0 0 1px rgba(47,183,184,.20)'));
  assert.ok(ring.includes('button:active{transform:scale(.93)!important'));
  for (const property of ['width:', 'height:', 'gap:', 'grid-template-columns:']) assert.ok(!ring.includes(property), `unexpected keypad geometry change: ${property}`);
  assert.ok(mobile.includes('id="login-keypad-green-ring"'));
});
