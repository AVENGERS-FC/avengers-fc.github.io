import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GkTracker, summarizeGk, PanelTracker, type GkRead } from './fc27panel';
// مقطع حقيقي: الحارس Marteta (الصف 11 في الجدول) — تبويب الدفاع، ثم أصفار لحظة الفتح، ثم الأرقام، ثم تمرير القائمة لتحت
const seq = JSON.parse(readFileSync(join(__dirname, '__fixtures__/fc27-panel/gk-sequence.json'), 'utf8')) as GkRead[];
const tr = new GkTracker(); seq.forEach(p => tr.feed(p));
const truth = { row: 10, saves: 0, penalty_saves: 0, conceded: 1, shots_on_target: 1 };
const pick = (r: ReturnType<typeof summarizeGk>) => r && { row: r.row, saves: r.saves, penalty_saves: r.penalty_saves, conceded: r.conceded, shots_on_target: r.shots_on_target };
assert.deepEqual(pick(summarizeGk(tr.samples, 1)), truth);       // مع النتيجة (الخصم سجل 1)
assert.deepEqual(pick(summarizeGk(tr.samples, null)), truth);    // بدون النتيجة: يتجاهل أصفار لحظة الفتح
// تبويب الدفاع وإطارات التمرير ما تنقبل أبداً
assert.ok(tr.samples.every(s => s.hl === 10 && s.v[1] === String(Number(s.v[2]) + Number(s.v[3]))));
assert.ok(!tr.samples.some(s => s.v[0] === '5'));
// إطارات لاعب ميدان (A. BLACK) في تبويب ثاني أرقامه الأولى أصفار: تنرفض لأن صفه مو صف الحارس
const field = [0, 1, 2].map(i => ({ t: i, hl: 0, hlMargin: 30, v: '0,0,0,0,0,2,0,0,0,4,2,50,1'.split(','), other: 0 }));
const tr2 = new GkTracker(); [...field, ...seq].forEach(p => tr2.feed(p));
assert.deepEqual(pick(summarizeGk(tr2.samples, null, new Set([10]))), truth);
console.log(`✓ FC27 goalkeeper tab: saves 0, penalty saves 0, conceded 1 (matches score) from ${tr.samples.length} valid frames; defence tab and scrolling rejected`);
void PanelTracker;
