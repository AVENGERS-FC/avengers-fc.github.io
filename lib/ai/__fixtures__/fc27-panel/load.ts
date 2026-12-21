import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import type { Frame } from '../../fc27panel';

const DIR = __dirname;
export const META = JSON.parse(readFileSync(join(DIR, 'meta.json'), 'utf8')) as {
  width: number; height: number; team: number[];
  frames: { id: string; hl: number; player: number[]; crops: { file: string; x: number; y: number; w: number; h: number }[] }[];
};

/** يبني إطاراً كاملاً (أسود) ويلصق فيه القصاصات المحفوظة من المقطع الحقيقي */
export function loadFrame(id: string): Frame {
  const f = META.frames.find(x => x.id === id)!;
  const W = META.width, H = META.height, data = new Uint8ClampedArray(W * H * 4);
  for (const c of f.crops) {
    const raw = gunzipSync(readFileSync(join(DIR, c.file)));
    for (let y = 0; y < c.h; y++) data.set(raw.subarray(y * c.w * 4, (y + 1) * c.w * 4), ((c.y + y) * W + c.x) * 4);
  }
  return { width: W, height: H, data };
}
