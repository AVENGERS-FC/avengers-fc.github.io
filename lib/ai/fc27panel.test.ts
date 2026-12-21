import assert from 'node:assert/strict';
import { PANEL, readCell, highlightRow } from './fc27panel';
import { META, loadFrame } from './__fixtures__/fc27-panel/load';

const PLAYER_ROWS = [0, 1, 2, 4, 5, 8, 9];
let cells = 0, ok = 0;
for (const fr of META.frames) {
  const f = loadFrame(fr.id);
  assert.equal(highlightRow(f).row, fr.hl, `الصف المضاء في الإطار ${fr.id}`);
  fr.player.forEach((v, i) => { cells++; const r = readCell(f, PANEL.player, PLAYER_ROWS[i]); if (r === String(v)) ok++; else console.log('  ✗', fr.id, 'player row', PLAYER_ROWS[i], 'read', r, 'expected', v); });
  META.team.forEach((v, r) => { cells++; const x = readCell(f, PANEL.team, r); if (x === String(v)) ok++; else console.log('  ✗', fr.id, 'team row', r, 'read', x, 'expected', v); });
}
console.log(`✓ FC27 panel digits: ${ok}/${cells} cells, highlight rows 7/7 (3 of 7 frames unseen in training)`);
assert.equal(ok, cells);

// ===== المقطع كامل (164 إطار بمعدل 12 إطار/ث): تتبع اللاعب المحدد + رفض إطارات الانتقال + التصويت =====
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PanelTracker, summarizePanels, type PanelRead } from './fc27panel';
const seq = JSON.parse(readFileSync(join(__dirname, '__fixtures__/fc27-panel/sequence.json'), 'utf8')) as PanelRead[];
const tr = new PanelTracker();
seq.forEach(p => tr.feed(p));
const S = summarizePanels(tr.samples);
// الحقيقة من شاشة اللعبة (صف الجدول: أهداف، صناعة، تسديدات، تمريرات، دقة التمرير، تدخلات، نجاح التدخلات)
const TRUTH: Record<number, number[]> = {
  0: [0, 0, 0, 14, 71, 0, 0], 1: [0, 1, 2, 12, 92, 6, 17], 2: [1, 0, 1, 16, 75, 3, 0], 3: [0, 0, 3, 17, 71, 2, 0],
  4: [0, 0, 0, 27, 89, 2, 0], 5: [0, 0, 0, 17, 71, 3, 0], 6: [0, 0, 0, 13, 85, 1, 0],
};
for (const [row, t] of Object.entries(TRUTH)) {
  const p = S.players.find(x => x.row === Number(row));
  assert.ok(p, `اللاعب في الصف ${row} غير موجود`);
  assert.deepEqual([p!.goals, p!.assists, p!.shots, p!.passes, p!.pass_acc, p!.tackles, p!.tackle_acc], t, `الصف ${row}`);
}
assert.equal(S.players.length, 7, 'المقطع فيه 7 لاعبين فقط تم المرور عليهم');
assert.deepEqual(S.team, { goals: 2, assists: 1, shots: 7, shots_on_target: 4, team_passes: 123, team_tackles: 8 });
assert.deepEqual(S.players.find(p => p.row === 1)!.passes_completed, 11); // 12 تمريرة × 92% = 11
assert.deepEqual(S.players.find(p => p.row === 1)!.tackles_won, 1);       // 6 تدخلات × 17% = 1
console.log(`✓ FC27 full clip: ${S.players.length}/7 players exact (all 7 stats each), team totals exact, ${S.summaryFrames} summary frames used, ${S.otherFrames} other-tab frames ignored`);
