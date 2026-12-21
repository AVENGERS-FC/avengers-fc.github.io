import assert from 'node:assert/strict';
import { parseScoreBanner, voteScore } from './fc27score';
// نصوص OCR حقيقية من مقطع FC 27 (شريط النتيجة أعلى اليمين)
const real = [
  '90:00 .LAROGA 1-2 % AVENGE aS :\n| | | - ~» -',
  '> | 90:00 LAROGA 1-2 @ AVENGERS | =', '. | 90:00 LAROGA 1-2 @ AVENGERS', '" ¥ | a LAROGA 1-2 @ AVENGERS | _',
  'Z- LAROGA 1-2 @ AVENGERS', '5- LAROGA 1-2 @ AVENGERS', '- LAROGA 1-2 @ AVENGERS', '> 90:00 LAROGA 1-2 @ AVENGERS',
  '¢ «) | : . | a | wit', 'i. > -', '=] ~', '',
];
const reads = real.map(parseScoreBanner);
assert.equal(reads.filter(Boolean).length, 8);
for (const r of reads.filter(Boolean)) assert.deepEqual(r, { ours: 2, theirs: 1, opponent: 'LAROGA' });
assert.deepEqual(voteScore(reads).score, { ours: 2, theirs: 1, opponent: 'LAROGA' });
// AVENGERS على اليسار (أرضنا)
assert.deepEqual(parseScoreBanner('90:00 AVENGERS 3-0 BLITZ'), { ours: 3, theirs: 0, opponent: 'BLITZ' });
// الوقت 90:00 ما ينحسب نتيجة، ولا سطر بدون AVENGERS
assert.equal(parseScoreBanner('90:00 LAROGA'), null);
assert.equal(parseScoreBanner('BLITZ 1-2 LAROGA'), null);
// قراءة وحدة أو قراءات متضاربة → ما نعتمد
assert.equal(voteScore([parseScoreBanner('LAROGA 1-2 AVENGERS')]).score, null);
assert.equal(voteScore([{ ours: 2, theirs: 1, opponent: 'X' }, { ours: 2, theirs: 1, opponent: 'X' }, { ours: 2, theirs: 4, opponent: 'X' }]).score, null);
console.log('✓ FC27 score banner: 8/8 real reads = AVENGERS 2-1 LAROGA, side detection, voting');
