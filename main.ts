// Sundara — Courier of the Seven Shores: hand-in program (Node 22, standard
// library only). The game itself is the static site under game/ — an open
// world continent that plays offline in a desktop browser — and this program
// delivers it: it copies game/ and screenshots/ beside this file into the
// output directory and writes dossier.json there with the vendored make.fun
// library, exactly the summary the judge reads.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with `node serve.ts`, then open the printed address.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');

// Fail early with a plain message if the entry is incomplete, rather than
// handing the grader a half-copied world.
if (!existsSync(join(gameDir, 'index.html'))) {
  console.error('main.ts: game/index.html is missing — nothing to hand in.');
  process.exit(1);
}
const screenshots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort()
  : [];
if (screenshots.length < 3 || screenshots.length > 4) {
  console.error(`main.ts: screenshots/ holds ${screenshots.length} images; the entry needs 3 or 4.`);
  process.exit(1);
}
for (const name of screenshots) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) {
    console.error(`main.ts: screenshots/${name} is ${bytes} bytes, over the 256 KiB cap.`);
    process.exit(1);
  }
}

// Copy the world and its screenshots. The output directory itself is only
// ever created recursively (safe when it already exists as a mount); nothing
// here removes or re-permissions it.
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// The scorer's caps: dossier text budget, screenshot count and size, and the
// game tree's file/byte/path limits. buildDossier refuses anything over.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const gameFiles = countFiles(join(out, 'game'));
  console.log(
    `Sundara handed in: ${gameFiles} game files, ${screenshots.length} screenshots ` +
    `(${screenshots.join(', ')}), dossier.json ${Buffer.byteLength(dossier)} bytes.`,
  );
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: buildDossier refused this entry: ${err.message}`);
  process.exit(1);
}

function countFiles(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += entry.isDirectory() ? countFiles(join(dir, entry.name)) : 1;
  }
  return total;
}
