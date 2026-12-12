// Emberfall Spire — program/v1 entrypoint.
//
// The playable game is a folder of static files (game/): no bundler, no
// build step, and it never touches the network at runtime. The four
// screenshots/ images are real renders captured from that same page.
//
// Running this file copies game/ and screenshots/ into the harness output
// folder and then asks the vendored make.fun helper to write dossier.json,
// so the dossier the grader recomputes matches byte for byte.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Absolute path of the repository root (the folder holding this file).
const ROOT = fileURLToPath(new URL('.', import.meta.url));

// Where the harness wants the staged output; /output inside the grader.
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Per-image ceiling from the bounty rules: 256 KiB.
const SHOT_BYTE_CAP = 256 * 1024;

// The six script modules index.html loads, in load order.
const GAME_MODULES = [
  'data.js',
  'foes.js',
  'audio.js',
  'engine.js',
  'render.js',
  'main.js',
];

function abort(reason: string): never {
  throw new Error(`emberfall-spire staging failed: ${reason}`);
}

function requireFile(relativePath: string): void {
  const absolute = join(ROOT, relativePath);
  if (!existsSync(absolute) || !statSync(absolute).isFile()) {
    abort(`${relativePath} is missing from the entry`);
  }
}

// Sanity-check the entry before staging anything, and hand back the
// screenshot file names so the caller can log what was found.
function auditEntry(): string[] {
  requireFile(join('game', 'index.html'));
  for (const moduleName of GAME_MODULES) {
    requireFile(join('game', 'src', moduleName));
  }

  const shotsFolder = join(ROOT, 'screenshots');
  if (!existsSync(shotsFolder)) {
    abort('screenshots/ folder is missing from the entry');
  }
  const shotNames = readdirSync(shotsFolder)
    .filter((name) => !name.startsWith('.'))
    .sort();
  if (shotNames.length < 3 || shotNames.length > 4) {
    abort(`want 3 or 4 screenshots, found ${shotNames.length}`);
  }
  for (const name of shotNames) {
    const bytes = statSync(join(shotsFolder, name)).size;
    if (bytes > SHOT_BYTE_CAP) {
      abort(`screenshot ${name} weighs ${bytes} bytes, above the 256 KiB cap`);
    }
  }
  return shotNames;
}

// ---- staging ---------------------------------------------------------------

const screenshots = auditEntry();
console.log(
  `emberfall-spire: entry looks complete, ${screenshots.length} screenshots ` +
    `(${screenshots.join(', ')})`,
);

mkdirSync(OUTPUT_DIR, { recursive: true });

const foldersToStage = ['game', 'screenshots'];
for (const folder of foldersToStage) {
  cpSync(join(ROOT, folder), join(OUTPUT_DIR, folder), { recursive: true });
}

// Caps mirror the bounty limits: 160 KiB of dossier text, at most four
// screenshots of 256 KiB each, and a generous ceiling for the game folder.
const dossierText = buildDossier(OUTPUT_DIR, {
  game_path_max_bytes: 1000,
  game_max_bytes: 50331648,
  game_max_files: 993,
  screenshots: { max_bytes: 262144, max: 4 },
  text_max_bytes: 163840,
});
writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierText);

console.log(
  `emberfall-spire: staged game/ + screenshots/ and wrote dossier.json ` +
    `under ${OUTPUT_DIR}`,
);
