// main.ts — entry point for the make.fun harness. Copies the game and its
// screenshots into the output directory and writes dossier.json there using
// the kit's buildDossier. Deterministic: two runs write identical bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

  try {
    mkdirSync(outDir, { recursive: true });
    cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
    cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), {
      recursive: true,
    });

    const result: unknown = buildDossier(outDir, CAPS);
    const dossierPath = join(outDir, 'dossier.json');
    if (!existsSync(dossierPath)) {
      if (result instanceof Uint8Array) {
        // The kit hands back the dossier JSON as raw bytes.
        writeFileSync(dossierPath, result);
      } else if (typeof result === 'string' && result.length > 0) {
        writeFileSync(dossierPath, result.endsWith('\n') ? result : result + '\n');
      } else if (result && typeof result === 'object') {
        writeFileSync(dossierPath, JSON.stringify(result, null, 2) + '\n');
      } else {
        throw new Error(
          'buildDossier returned no dossier and wrote no dossier.json',
        );
      }
    }
    console.log(`Harbour Lights dossier written to ${dossierPath}`);
  } catch (error) {
    console.error(
      `Failed to build the Harbour Lights dossier: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
    process.exit(1);
  }
}

main();
