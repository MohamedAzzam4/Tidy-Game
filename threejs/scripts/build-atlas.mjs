#!/usr/bin/env node
/**
 * Build and check the label atlas.
 *
 * The atlas is composed from the approved `tag_cX_sY.png` textures
 * (`godot/fp/tex/` on origin/3d-first-pass), never redrawn: the plan's T1.2
 * Work line names those textures as the source. Composition is a pixel paste,
 * so this script runs the Python composer and then verifies the result.
 *
 *   node scripts/build-atlas.mjs           compose and verify
 *   node scripts/build-atlas.mjs --check   verify only, no write
 */
import { execFileSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const atlas = resolve(root, 'public/label-atlas.png');
const tags = resolve(root, 'public/tags');
const checkOnly = process.argv.includes('--check');

const expected = [];
for (let s = 0; s < 4; s += 1) {
  for (let c = 0; c < 8; c += 1) expected.push(`tag_c${c}_s${s}.png`);
}
const missing = expected.filter((name) => !existsSync(resolve(tags, name)));
if (missing.length) {
  console.error(`missing ${missing.length} approved tag(s) in public/tags: ${missing.slice(0, 4).join(', ')}`);
  process.exit(1);
}

if (!checkOnly) {
  execFileSync('python3', [resolve(here, 'compose-atlas.py')], { stdio: 'inherit' });
} else if (!existsSync(atlas)) {
  console.error('no atlas at public/label-atlas.png');
  process.exit(1);
}

const size = statSync(atlas).size;
if (size === 0) {
  console.error('atlas is empty');
  process.exit(1);
}
console.log(`atlas ok: ${expected.length} approved tags -> public/label-atlas.png (${size} bytes)`);
