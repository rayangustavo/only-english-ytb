import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const distDir = resolve(root, 'dist');

// Keep distDir's inode intact across rebuilds so browser unpacked-extension watchers stay valid.
await mkdir(distDir, { recursive: true });
for (const entry of await readdir(distDir)) {
  await rm(resolve(distDir, entry), { recursive: true, force: true });
}

await build({
  entryPoints: {
    'main-bridge': resolve(root, 'src/content/main-bridge.ts'),
    controller: resolve(root, 'src/content/controller.ts'),
    popup: resolve(root, 'src/popup/popup.ts'),
  },
  outdir: distDir,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['chrome120'],
  sourcemap: false,
  minify: false,
  legalComments: 'none',
});

await copyFile(resolve(root, 'src/content/styles.css'), resolve(distDir, 'styles.css'));
await copyFile(resolve(root, 'src/popup/popup.html'), resolve(distDir, 'popup.html'));
await copyFile(resolve(root, 'src/popup/popup.css'), resolve(distDir, 'popup.css'));

const distIconsDir = resolve(distDir, 'icons');
await mkdir(distIconsDir, { recursive: true });
for (const iconName of ['icon-16.png', 'icon-32.png', 'icon-48.png', 'icon-128.png']) {
  await copyFile(resolve(root, 'src/icons', iconName), resolve(distIconsDir, iconName));
}

await copyFile(resolve(root, 'src/manifest.json'), resolve(distDir, 'manifest.json'));

console.log('Built extension into dist/');
