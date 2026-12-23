const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const ui = html.split('<style id="ui-unification-v290">')[1]?.split('</style>')[0] || '';
const mobile = fs.readFileSync(path.join(root, 'www', 'index.html'), 'utf8');

test('2.9.0 UI: mobile student/class counts stay side by side', () => {
  assert.ok(ui.includes('flex-direction:row!important'));
  assert.ok(ui.includes('grid-column:1/-1!important'));
  assert.ok(html.includes('class="kp-pop-stat"'));
});

test('2.9.0 UI: debt actions, student/staff save-cancel buttons, and every button have keyboard feedback', () => {
  for (const selector of ['button:not(:disabled):active', 'button[data-a="rcvauto"]', 'button[data-a="debtedit"]', 'button[data-a="pfile"]', '.fm-modal .fm-foot #mok', '.fm-modal .fm-foot #mno']) assert.ok(ui.includes(selector), selector);
});

test('2.9.0 UI: green/red transaction LEDs, payroll tabs, and restrained report title accents', () => {
  for (const selector of ['#t_tx .sgm>button.g.on', '#t_tx .sgm>button.r.on', '#s_pay details.pay-acc>summary', '[data-pp="ins"]', '[data-pp="tax"]', '[data-a="rtab"]', '--r-accent']) assert.ok(ui.includes(selector), selector);
  assert.ok(mobile.includes('<style id="ui-unification-v290">'));
  assert.ok(mobile.includes('flex-direction:row!important'));
});
