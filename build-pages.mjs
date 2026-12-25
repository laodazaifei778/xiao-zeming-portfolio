// Cloudflare Pages: node build-pages.mjs, output directory: dist.
// Only copy tracked website files. Original videos remain in assets/.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const maxSize = 25 * 1024 * 1024;
const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
const revision = git('rev-parse', 'HEAD');
const files = git('ls-files', '-z').split('\0').filter(name =>
  /^[^/]+\.(html|js|css)$/.test(name) || name.startsWith('assets/')
);
const sources = JSON.parse(await readFile('pages-media/sources.json', 'utf8'));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const pointer = data => data.length < 512 &&
  /^version https:\/\/git-lfs.github.com\/spec\/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize (\d+)\s*$/.exec(data.toString());

// Git integrations may check out only LFS pointers. Resolve the exact public
// revision at build time, never on the visitor's device.
async function materialize(name, ref) {
  const path = name.split('/').map(encodeURIComponent).join('/');
  const url = 'https://media.githubusercontent.com/media/laodazaifei778/xiao-zeming-portfolio/' + revision + '/' + path;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, {signal: AbortSignal.timeout(90000)});
      if (!res.ok) throw new Error(name + ': HTTP ' + res.status);
      const bytes = Buffer.from(await res.arrayBuffer());
      if (bytes.length !== Number(ref[2]) || sha256(bytes) !== ref[1]) {
        throw new Error(name + ': LFS file integrity check failed');
      }
      return bytes;
    } catch (error) {
      if (i === 2) throw error;
      await delay(1500 * (i + 1));
    }
  }
}

async function video(name, destination) {
  const info = await stat(name);
  let ref = info.size < 512 && pointer(await readFile(name));
  let source = name;
  if ((ref ? Number(ref[2]) : info.size) > maxSize) {
    // Fail rather than silently showing an outdated preview after a replacement.
    const originalHash = ref ? ref[1] : sha256(await readFile(name));
    if (sources[name] !== originalHash) {
      throw new Error(name + ': refresh its web copy and original SHA-256 in pages-media/');
    }
    source = 'pages-media/' + name;
  }
  let data = await readFile(source);
  ref = pointer(data);
  if (ref) data = await materialize(source, ref);
  if (data.length > maxSize || data.toString('ascii', 4, 8) !== 'ftyp') {
    throw new Error('Invalid or oversized MP4: ' + source);
  }
  await writeFile(destination, data);
}

if (!files.includes('index.html')) throw new Error('Missing website entry');
const videos = [];
for (const name of files) {
  const destination = join('dist', name);
  await mkdir(dirname(destination), {recursive:true});
  if (name.endsWith('.mp4')) videos.push([name, destination]);
  else {
    if ((await stat(name)).size > maxSize) throw new Error('Oversized asset: ' + name);
    await copyFile(name, destination);
  }
}
for (let i = 0; i < videos.length; i += 3) {
  await Promise.all(videos.slice(i, i + 3).map(args => video(...args)));
}
console.log('Pages output ready: ' + files.length + ' files including ' + videos.length + ' MP4 videos.');
