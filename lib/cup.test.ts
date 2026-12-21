import assert from 'node:assert/strict';
import { decideQualification, firstLegOf } from './cup';
const mk = (id: string, leg: any, at: string, o: number | null, t: number | null, opp = 'LAROGA') => ({ id, opponent: opp, scheduled_at: at, leg, our_score: o, their_score: t });
const L1 = mk('a', 'first', '2026-12-20T20:00', 1, 2);
const others = [L1, mk('x', 'first', '2026-12-19T20:00', 5, 0, 'BLITZ')];
assert.equal(decideQualification(L1, 1, 2, others).qualified, false);                          // الذهاب ما يحسم
let d = decideQualification(mk('b', 'second', '2026-12-21T20:00', null, null), 3, 1, others);  // 1-2 ثم 3-1 = 4-3
assert.deepEqual([d.qualified, d.aggregate], [true, { ours: 4, theirs: 3 }]);
d = decideQualification(mk('b', 'second', '2026-12-21T20:00', null, null), 1, 0, others);      // 2-2 بالمجموع → فاصلة
assert.deepEqual([d.qualified, d.aggregate], [false, { ours: 2, theirs: 2 }]); assert.match(d.note, /الفاصلة/);
d = decideQualification(mk('b', 'second', '2026-12-21T20:00', null, null), 0, 0, others);      // 1-2 بالمجموع → خروج
assert.equal(d.qualified, false);
assert.equal(decideQualification(mk('c', 'decider', '2026-12-22T20:00', null, null), 2, 1, others).qualified, true);
assert.equal(firstLegOf(mk('b', 'second', '2026-12-21T20:00', null, null, ' laroga '), others)?.id, 'a'); // نفس الخصم بغض النظر عن المسافات والحروف
assert.ok(decideQualification(mk('b', 'second', '2026-12-21T20:00', null, null, 'NEW'), 2, 0, others).review);   // ما فيه ذهاب
console.log('✓ cup legs: first leg waits, aggregate decides on second leg, tie → decider, decider decides');
