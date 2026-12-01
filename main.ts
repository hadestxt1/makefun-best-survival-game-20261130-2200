// Emberfall Hollow — hand-in program (Node 22, standard library only).
//
// The game itself is the static site under game/ (open game/index.html
// in a desktop browser; it plays offline). This program hands the entry
// in: it copies game/ and screenshots/ from beside itself into the
// output directory (/output in the grader, MAKEFUN_OUTPUT_DIR outside
// it) and writes dossier.json there with the kit library's
// buildDossier, under the scorer's caps. It writes nowhere else, and
// two runs over the same repository produce byte-identical output:
// files are copied in sorted path order and nothing reads a clock.
//
// Play it locally with `node serve.ts`, then open the printed address.
// Reproduce the hand-in with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The sealed scorer's caps for this bounty: the dossier text budget,
// at most four screenshots of 256 KiB each, and the game tree limits
// that leave room for screenshots/ and dossier.json under the output
// directory's own entry cap.
const scorerCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Every file under `dir`, as paths relative to it, in sorted order. */
function listFilesSorted(dir: string): string[] {
  const found: string[] = [];
  const walk = (rel: string): void => {
    const entries = readdirSync(join(dir, rel), { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const childRel = rel === '' ? entry.name : rel + '/' + entry.name;
      if (entry.isDirectory()) walk(childRel);
      else if (entry.isFile()) found.push(childRel);
    }
  };
  walk('');
  return found;
}

/** Copy a whole directory tree into the output, creating folders as needed. */
function copyTreeInto(sourceDir: string, destDir: string): void {
  mkdirSync(destDir, { recursive: true });
  for (const rel of listFilesSorted(sourceDir)) {
    const dest = join(destDir, rel);
    mkdirSync(join(dest, '..'), { recursive: true });
    copyFileSync(join(sourceDir, rel), dest);
  }
}

mkdirSync(outputDir, { recursive: true });
copyTreeInto(join(repoDir, 'game'), join(outputDir, 'game'));
copyTreeInto(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'));

try {
  const dossier = buildDossier(outputDir, scorerCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (err) {
  if (err instanceof DossierError) {
    console.error('dossier refused: ' + err.message);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// A short receipt for local runs (the grader keeps its own counsel).
if (process.exitCode !== 1) {
  const gameFiles = listFilesSorted(join(outputDir, 'game'));
  const shots = listFilesSorted(join(outputDir, 'screenshots'));
  const dossierBytes = statSync(join(outputDir, 'dossier.json')).size;
  console.log(
    'handed in ' + gameFiles.length + ' game files and ' + shots.length +
    ' screenshots; dossier.json is ' + dossierBytes + ' bytes',
  );
}
