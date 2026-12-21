// اختبار قارئ جدول FC 27 على نصوص حقيقية مقروءة من مقطع اللعبة: npx tsx lib/ai/fc27.test.ts
import assert from 'node:assert/strict';
import { parseFc27Table, voteFc27 } from './fc27';

const roster = ['A. STORM', 'Fast K7', 'Irayyan', 'Kqrnzb', 'lunarNova', 'A. Fawz', 'k7wrz91', 'cVOLTX', 'Abu Hamad', 'ImNeverlate', 'Vortexa']
  .map((n, i) => ({ id: 'p' + i, name: n, fc_id: n }));
const F1 = `‘ca A.STORM 67 oO oO
LS FastK7 6.7 0 1
RS lrayyan 7.5 1 0
CAM Kqrnzb 6.7 1) Le]
LCM lunarNova 7.8 0 0
RCM A. Fawz 6.8 Oo 0
CDM ss k7wrz91 7.3 0 0
LB cVOLTX 7.4 ie) 0
RCB AbuHamad 8.6 1 0
RB ImNeverlate 8.2 0 0
GK Vortexa 5.4 0 2`;
const F2 = `LCB A. STORM 6.7 0 0
LS Fast K7 6.7 0 1
RS Irayyan 7.5 1 ' 0
CAM Kqrnzb 6.7 i) 0
LCM lunarNova 7.8 0 0
RCM A. Fawz 6.8 i) 0
CDM k7wrz91 7.3 0 0
LB cVOLTX 7.4 0 i)
RCB Abu Hamad 8.6 1 i)
RB ImNeverlate 8.2 ie) 0
GK Vortexa 5.4 0 2)`;
const F3 = `LCB A. STORM 6.7 0 0
LS Fast K7 6.7 0 1
RS lrayyan 7.5 1 0
CAM Kqrnzb 6.7 0 0
LCM lunarNova 78 0 0
RCM A. Fawz 6.8 i) 0
CDM k7wrz91 7.3 0 ie)
LB cVOLTX 7.4 it) 0
RCB Abu Hamad 8.6 1 0
RB ImNeverlate 8.2 0 0
GK Vortexa 5.4 0 0`;
const F4 = `LCB A. STORM 6.7 0 0
LS FastK7 6.7 0 1
RS lrayyan 7.5 1 0
CAM Kqrnzb 6.7 0 0
LCM lunarNova 7.8 0 0
RCM A. Fawz 6.8 Le) 0
LB cVOLTX 7.4 0 0
RCB Abu Hamad 8.6 1 0
RB ImNeverlate 8.2 0 0
GK Vortexa 5.4 .?) 12)`;

import real from './__fixtures__/fc27-frames.json';
const frames = [F1, F2, F3, F4].map(t => parseFc27Table(t, roster));
const realFrames = (real as string[]).map(t => parseFc27Table(t, roster));
assert.ok(frames[1].length === 11, 'كل اللاعبين الـ11 من إطار واحد نظيف');
const v = voteFc27(frames);
const get = (n: string) => v.find(x => x.player_id === roster.find(r => r.name === n)!.id)!;
const expect: Record<string, [number, number, number, string]> = {
  'A. STORM': [6.7, 0, 0, 'CB'], 'Fast K7': [6.7, 0, 1, 'ST'], Irayyan: [7.5, 1, 0, 'ST'], Kqrnzb: [6.7, 0, 0, 'CAM'],
  lunarNova: [7.8, 0, 0, 'CM'], 'A. Fawz': [6.8, 0, 0, 'CM'], k7wrz91: [7.3, 0, 0, 'CDM'], cVOLTX: [7.4, 0, 0, 'LB'],
  'Abu Hamad': [8.6, 1, 0, 'CB'], ImNeverlate: [8.2, 0, 0, 'RB'], Vortexa: [5.4, 0, 0, 'GK'],
};
for (const [n, [r, g, a, pos]] of Object.entries(expect)) {
  const x = get(n);
  assert.ok(x, 'لم يُعثر على ' + n);
  assert.deepEqual([x.rating, x.goals, x.assists, x.position], [r, g, a, pos], n);
}
// 14 إطاراً حقيقياً مقروءاً من مقطع لعبة فعلي
const v2 = voteFc27(realFrames);
for (const [n, [r, g, a, pos]] of Object.entries(expect)) {
  const x = v2.find(y => y.player_id === roster.find(q => q.name === n)!.id)!;
  assert.ok(x, '(real) لم يُعثر على ' + n);
  assert.deepEqual([x.rating, x.goals, x.assists, x.position], [r, g, a, pos], '(real) ' + n);
}
console.log('✓ FC27 real video: 14 frames → 11/11 players correct');
console.log('✓ FC27 table: 11/11 players, ratings, goals, assists and positions correct after voting');
