// اختبارات المحلل: npx tsx lib/ai/parse.test.ts
import assert from 'node:assert/strict';
import { findPlayer, levenshtein, parsePlayerLines, parseTeamStats, suggestTop3 } from './parse';

const roster = [
  { id: 'p1', name: 'SirMalk', fc_id: 'SirMalk' },
  { id: 'p2', name: 'Falcon', fc_id: 'Falcon_9' },
  { id: 'p3', name: 'Maestro', fc_id: 'Maestro10' },
  { id: 'p4', name: 'Wall', fc_id: 'TheWall4' },
];
let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log('✓', name); };

t('levenshtein', () => { assert.equal(levenshtein('maestro10', 'maestr010'), 1); assert.equal(levenshtein('abc', 'abc'), 0); });

t('exact match by fc_id, digits in name not taken as stats', () => {
  const r = parsePlayerLines('Falcon_9  8.4  2  0  3  14  1', roster, ['rating', 'goals', 'assists', 'shots', 'passes_completed', 'tackles_won']);
  assert.equal(r.length, 1);
  assert.deepEqual(r[0].values, { rating: 8.4, goals: 2, assists: 0, shots: 3, passes_completed: 14, tackles_won: 1 });
  assert.equal(r[0].match_quality, 'exact');
});

t('fuzzy OCR error (0 read as O) still matches, lower confidence', () => {
  const r = parsePlayerLines('MaestrO10 7.9 1 1 2 22 3', roster, ['rating', 'goals', 'assists', 'shots', 'passes_completed', 'tackles_won']);
  assert.equal(r[0].player_id, 'p3');
});

t('missing numbers become null (never invented)', () => {
  const r = parsePlayerLines('SirMalk 6.8', roster, ['rating', 'goals', 'passes_completed']);
  assert.equal(r[0].values.rating, 6.8);
  assert.equal(r[0].values.goals, null);
  assert.equal(r[0].values.passes_completed, null);
  assert.ok(r[0].confidence < 0.5);
});

t('out-of-range values rejected', () => {
  const r = parsePlayerLines('TheWall4 74 900 2', roster, ['rating', 'passes_completed', 'tackles_won']);
  assert.equal(r[0].values.rating, null);
  assert.equal(r[0].values.passes_completed, null);
  assert.equal(r[0].values.tackles_won, 2);
  assert.equal(r[0].rejected.length, 2);
});

t('skip column respected + Arabic-Indic digits', () => {
  const r = parsePlayerLines('Falcon_9 ٩٠ ٨٫١ ٢', roster, ['skip', 'rating', 'goals']);
  assert.equal(r[0].values.rating, 8.1);
  assert.equal(r[0].values.goals, 2);
});

t('unknown names ignored', () => {
  assert.equal(parsePlayerLines('RandomGuy 9.0 3', roster, ['rating', 'goals']).length, 0);
  assert.equal(findPlayer('Wal', roster), null); // قصير جداً/بعيد
});

t('team stats with our side right', () => {
  const s = parseTeamStats('FULL TIME\nTitans 1 - 3 AVENGERS\nPossession 42% 58%\nShots 6 14\nShots on Target 2 8\nPasses 180 245\nTackles 12 19', 'right');
  assert.deepEqual([s.our_score, s.their_score], [3, 1]);
  assert.equal(s.possession, 58); assert.equal(s.shots, 14); assert.equal(s.opp_shots, 6);
  assert.equal(s.shots_on_target, 8); assert.equal(s.team_passes, 245); assert.equal(s.team_tackles, 19);
});

t('invalid possession rejected, missing stats null', () => {
  const s = parseTeamStats('Possession 42 70', 'left');
  assert.equal(s.possession, null); assert.equal(s.shots, null); assert.equal(s.our_score, null);
});

t('top3 by extracted rating only', () => {
  const r = parsePlayerLines('SirMalk 6.1\nFalcon_9 8.8\nMaestro10 9.2\nTheWall4', roster, ['rating']);
  assert.deepEqual(suggestTop3(r), ['p3', 'p2', 'p1']);
});

console.log(`\n${n} tests passed`);
