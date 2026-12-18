#!/usr/bin/env node
/**
 * Checks the extension and zips it for upload to the Chrome Web Store.
 *   node scripts/package.js   ->   dist/circle-back-<version>.zip
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const extDir = join(root, 'extension');
const manifest = JSON.parse(await readFile(join(extDir, 'manifest.json'), 'utf8'));
const problems = [];

// Every file the manifest points at must exist.
const referenced = [
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  manifest.action?.default_popup,
  manifest.background?.service_worker,
].filter(Boolean);
for (const file of referenced) {
  if (!existsSync(join(extDir, file))) problems.push(`Missing file referenced by manifest: ${file}`);
}

// Every relative import / script / stylesheet must resolve.
async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(path)));
    else out.push(path);
  }
  return out;
}
const files = await walk(extDir);
for (const file of files.filter((f) => /\.(js|html)$/.test(f))) {
  const text = await readFile(file, 'utf8');
  const refs = [...text.matchAll(/(?:from\s+|src=|href=)['"](\.{0,2}\/?[\w./-]+\.(?:js|css|png|svg))['"]/g)].map((m) => m[1]);
  for (const ref of refs) {
    if (!existsSync(join(dirname(file), ref))) problems.push(`${relative(root, file)}: cannot resolve ${ref}`);
  }
}

// The store limits the description to 132 characters.
const messages = JSON.parse(await readFile(join(extDir, '_locales', 'en', 'messages.json'), 'utf8'));
if (messages.extDescription.message.length > 132) problems.push('Description is longer than 132 characters.');
if (messages.extName.message.length > 75) problems.push('Name is longer than 75 characters.');

if (problems.length) {
  console.error(problems.map((p) => `✗ ${p}`).join('\n'));
  process.exit(1);
}

const distDir = join(root, 'dist');
const zipPath = join(distDir, `circle-back-${manifest.version}.zip`);
await mkdir(distDir, { recursive: true });
await rm(zipPath, { force: true });
execFileSync('zip', ['-r', '-X', '-q', zipPath, '.', '-x', '*.DS_Store', '-x', '__MACOSX/*'], { cwd: extDir });
console.log(`✓ ${relative(root, zipPath)} (${files.length} files, version ${manifest.version})`);
