/**
 * Converts the WebM videos in demo/ to MP4 (H.264 + silent AAC) for Instagram,
 * TikTok, WhatsApp and iPhones. Uses the ffmpeg binary from @ffmpeg-installer/ffmpeg.
 * Run: npm run mp4   (or: npx tsx scripts/to-mp4.ts demo/some.webm)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';

const inputs = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync('demo').filter((f) => f.endsWith('.webm')).map((f) => join('demo', f));
if (!inputs.length) throw new Error('No .webm files in demo/. Run npm run promo or npm run demo first.');

for (const input of inputs) {
  if (!existsSync(input)) throw new Error(`Not found: ${input}`);
  const output = input.replace(/\.webm$/, '.mp4');
  const r = spawnSync(ffmpeg.path, [
    '-y', '-loglevel', 'error',
    '-i', input,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', // some apps reject videos with no audio track
    '-map', '0:v:0', '-map', '1:a:0', '-shortest',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k',
    '-movflags', '+faststart',
    output,
  ], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`ffmpeg failed on ${input}`);
  console.log(`Saved ${output}`);
}
