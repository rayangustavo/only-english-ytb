import { copyFile, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const root = resolve(import.meta.dirname, '..');
const distDir = resolve(root, 'dist');

await rm(distDir, { recursive: true, force: true });
await mkdir(distDir, { recursive: true });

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

await copyFile(resolve(root, 'src/manifest.json'), resolve(distDir, 'manifest.json'));
await copyFile(resolve(root, 'src/content/styles.css'), resolve(distDir, 'styles.css'));
await copyFile(resolve(root, 'src/popup/popup.html'), resolve(distDir, 'popup.html'));
await copyFile(resolve(root, 'src/popup/popup.css'), resolve(distDir, 'popup.css'));

console.log('Built extension into dist/');
