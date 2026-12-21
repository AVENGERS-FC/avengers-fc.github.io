/** يولّد قوالب أرقام خط FC 27 من إطارات حقيقية معروفة القيم → lib/ai/fc27-digits.json */
import { writeFileSync } from 'node:fs';
import { PANEL, glyphFeatures } from '../lib/ai/fc27panel';
import { META, loadFrame } from '../lib/ai/__fixtures__/fc27-panel/load';

const TRAIN = ['004', '027', '033', '064'];
const PLAYER_ROWS = [0, 1, 2, 4, 5, 8, 9];
const acc = new Map<string, { v: number[]; ar: number; n: number }>();
let skipped = 0;
function add(feats: { v: number[]; ar: number }[], value: number) {
  const s = String(value);
  if (feats.length !== s.length) { skipped++; return; }
  feats.forEach((g, i) => {
    const a = acc.get(s[i]) || { v: new Array(g.v.length).fill(0), ar: 0, n: 0 };
    g.v.forEach((x, j) => (a.v[j] += x)); a.ar += g.ar; a.n++; acc.set(s[i], a);
  });
}
for (const id of TRAIN) {
  const f = loadFrame(id), meta = META.frames.find(x => x.id === id)!;
  META.team.forEach((v, r) => add(glyphFeatures(f, PANEL.team, r), v));
  meta.player.forEach((v, i) => add(glyphFeatures(f, PANEL.player, PLAYER_ROWS[i]), v));
}
const templates = [...acc.entries()].sort().map(([d, a]) => ({ d, v: a.v.map(x => Number((x / a.n).toFixed(3))), ar: Number((a.ar / a.n).toFixed(3)), n: a.n }));
writeFileSync('lib/ai/fc27-digits.json', JSON.stringify({ source: 'FC27 أداء اللاعبين — مقطع حقيقي', frames: TRAIN, templates }));
console.log('digits:', templates.map(t => `${t.d}×${t.n}`).join(' '), '| skipped cells:', skipped);
