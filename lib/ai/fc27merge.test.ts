import assert from 'node:assert/strict';
import { mergePanel } from './fc27merge';
const panel = {
  summaryFrames: 30,
  team: { goals: 2, assists: 1, shots: 7, shots_on_target: 4, team_passes: 123, team_tackles: 8 },
  players: [
    { row: 1, frames: 3, share: 1, goals: 0, assists: 1, shots: 2, passes: 12, pass_acc: 92, tackles: 6, tackle_acc: 17, passes_completed: 11, tackles_won: 1 },
    { row: 2, frames: 3, share: 1, goals: 1, assists: 0, shots: 1, passes: 16, pass_acc: 75, tackles: 3, tackle_acc: 0, passes_completed: 12, tackles_won: 0 },
    { row: 8, frames: 3, share: 1, goals: 1, assists: 0, shots: 2, passes: 20, pass_acc: 90, tackles: 4, tackle_acc: 50, passes_completed: 18, tackles_won: 2 },
  ],
};
const v = (id: string, g: number, a: number) => ({ player_id: id, rating: 7, goals: g, assists: a, position: 'ST', frames: 5, confidence: 1, matched_text: id });
const rows = new Map([[1, { player_id: 'last', name_read: 'Last R9' }], [2, { player_id: 'izz', name_read: 'Izeeyad' }], [8, { player_id: 'abu', name_read: 'Abu Rajab' }]]);
// 1) كل شيء متطابق → بدون مراجعة، والقيم من اللوحة
let d = mergePanel([v('last', 0, 1), v('izz', 1, 0), v('abu', 1, 0)], panel, rows, 11, 8);
assert.deepEqual(d.review, []);
assert.equal(d.our_score, 2);
assert.deepEqual(d.players.map(p => [p.passes_completed, p.tackles_won, p.shots]), [[11, 1, 2], [12, 0, 1], [18, 2, 2]]);
assert.equal(d.team.team_passes, 123);
// 2) تعارض أهداف بين الجدول واللوحة → يوقف الاعتماد التلقائي
d = mergePanel([v('last', 1, 1), v('izz', 1, 0), v('abu', 1, 0)], panel, rows, 11, 8);
assert.ok(d.review!.some(r => r.startsWith('last') && r.includes('الأهداف')));
// 3) لاعب في الجدول ما انقرأت لوحته → مراجعة
d = mergePanel([v('last', 0, 1), v('izz', 1, 0), v('abu', 1, 0), v('gk', 0, 0)], panel, rows, 11, 8);
assert.ok(d.review!.some(r => r.startsWith('gk')));
console.log('✓ FC27 merge: exact merge, conflicts and missing panels block auto-approval');
