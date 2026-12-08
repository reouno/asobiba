// 生成した画像（Gemini など）をサイト用の軽い WebP にする。
//
//   node scripts/optimize-art.mjs <入力> <出力.webp> [--w 640] [--h 360] [--max-kb 30] [--key-green]
//
//   --w / --h     出力サイズ（cover で切り抜き）。片方だけなら比率維持
//   --max-kb      この容量に収まるまで品質を下げる（目安: サムネ 30、ゲーム内の1枚 100）
//   --key-green   背景のベタ緑(#00FF00)を透明にする（キャラ切り抜き用。生成時に緑背景で頼む）
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';

const [input, output, ...rest] = process.argv.slice(2);
if (!input || !output) {
  console.error('usage: node scripts/optimize-art.mjs <input> <output.webp> [--w N] [--h N] [--max-kb N] [--key-green]');
  process.exit(1);
}
const opt = (name, def) => {
  const i = rest.indexOf(name);
  return i >= 0 ? Number(rest[i + 1]) : def;
};
const w = opt('--w', undefined);
const h = opt('--h', undefined);
const maxKb = opt('--max-kb', 30);
const keyGreen = rest.includes('--key-green');

let img = sharp(input).rotate();
if (keyGreen) {
  // 緑が強いピクセルほど透明に。輪郭の緑かぶりも減らす
  const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const spill = g - Math.max(r, b);
    if (spill > 60) data[i + 3] = 0;
    else if (spill > 20) {
      data[i + 3] = Math.round(255 * (1 - (spill - 20) / 40));
      data[i + 1] = Math.max(r, b);
    }
  }
  img = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim();
}
if (w || h) img = img.resize(w, h, { fit: w && h ? 'cover' : 'inside', background: { r: 0, g: 0, b: 0, alpha: 0 } });

const src = await img.png().toBuffer();
let quality = 82;
let out;
for (;;) {
  out = await sharp(src).webp({ quality, alphaQuality: 80, effort: 6, smartSubsample: true }).toBuffer();
  if (out.length <= maxKb * 1024 || quality <= 40) break;
  quality -= 6;
}
await writeFile(output, out);
console.log(`${output}: ${(out.length / 1024).toFixed(1)} KB (quality ${quality})`);
