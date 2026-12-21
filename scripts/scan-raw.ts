/** أداة محلية: يمسح ملف rawvideo (RGBA) ويطبع قراءات اللوحة كـ JSON */
import { readFileSync, writeFileSync } from 'node:fs';
import { readPanel } from '../lib/ai/fc27panel';
const [file, w, h, fps, out] = process.argv.slice(2);
const W = +w, H = +h, size = W * H * 4, buf = readFileSync(file), reads = [];
for (let i = 0; (i + 1) * size <= buf.length; i++) reads.push(readPanel({ width: W, height: H, data: buf.subarray(i * size, (i + 1) * size) }, Number((i / +fps).toFixed(3))));
writeFileSync(out, JSON.stringify(reads));
console.log('frames', reads.length);
