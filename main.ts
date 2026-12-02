// Ember Ridge Grand Prix — submission assembler for make.fun
// best-racing-game-20261202-2000.
//
// What this file does, in order:
//   1. Validates the source tree next to it: game/index.html must exist, and
//      screenshots/ must hold 3 or 4 real PNG/JPEG images, each under
//      256 KiB and within the 1280 px long-side / 480 px short-side limits.
//   2. Copies game/ and screenshots/ into the output directory
//      (/output in the grader, or $MAKEFUN_OUTPUT_DIR locally).
//   3. Re-checks the copied tree instead of trusting the copy, then asks the
//      vendored make.fun library to write dossier.json into the output.
//   4. Reads dossier.json back and confirms its schema, cover index and
//      image count, then prints a short build summary.
//
// Nothing here writes dossier.json by hand: the dossier always comes from
// buildDossier in vendor/makefun-game.ts.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_SCHEMA, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const REPO_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Screenshot rules from the competition brief.
const SHOT_MIN_COUNT = 3;
const SHOT_MAX_COUNT = 4;
const SHOT_MAX_BYTES = 256 * 1024;
const SHOT_MAX_LONG_SIDE = 1280;
const SHOT_MIN_SHORT_SIDE = 480;

// How much summary text the dossier is allowed to hold, in bytes.
const DOSSIER_TEXT_BUDGET = 160 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

interface TreeEntry {
  rel: string;
  bytes: number;
}

interface ShotInfo {
  name: string;
  bytes: number;
  width: number;
  height: number;
}

function humanBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MiB`;
}

/** Every file under `dir`, as paths relative to it, in sorted order. */
function listTree(dir: string, prefix = ''): TreeEntry[] {
  const found: TreeEntry[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listTree(full, rel));
    else if (entry.isFile()) found.push({ rel, bytes: statSync(full).size });
  }
  return found.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
}

function startsWith(buf: Buffer, magic: number[]): boolean {
  return magic.every((byte, i) => buf[i] === byte);
}

/** Width and height from a PNG's IHDR chunk, or null when not a PNG. */
function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24 || !startsWith(buf, PNG_SIGNATURE)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** Width and height from a JPEG's first frame header, or null when not a JPEG. */
function jpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || !startsWith(buf, JPEG_SIGNATURE)) return null;
  let pos = 2;
  while (pos + 9 <= buf.length) {
    if (buf[pos] !== 0xff) return null;
    const marker = buf[pos + 1];
    if (marker === 0xd9) return null; // end of image before any frame header
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos += 2; // markers with no length field
      continue;
    }
    const segLen = buf.readUInt16BE(pos + 2);
    if (segLen < 2 || pos + 2 + segLen > buf.length) return null;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      return { height: buf.readUInt16BE(pos + 5), width: buf.readUInt16BE(pos + 7) };
    }
    pos += 2 + segLen;
  }
  return null;
}

function imageSize(buf: Buffer): { width: number; height: number; kind: string } | null {
  const png = pngSize(buf);
  if (png) return { ...png, kind: 'PNG' };
  const jpeg = jpegSize(buf);
  if (jpeg) return { ...jpeg, kind: 'JPEG' };
  return null;
}

/** Checks game/ and prints its file manifest. Returns the file list. */
function checkGameSource(problems: string[]): TreeEntry[] {
  const gameDir = join(REPO_ROOT, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing — the browser needs an entry page at the root of game/.');
    return [];
  }
  const files = listTree(gameDir);
  const total = files.reduce((sum, f) => sum + f.bytes, 0);
  console.log(`game/: ${files.length} files, ${humanBytes(total)} total`);
  for (const f of files) console.log(`  game/${f.rel} (${humanBytes(f.bytes)})`);
  return files;
}

/** Checks screenshots/ and prints one line per image. Returns the image list. */
function checkShotsSource(problems: string[]): ShotInfo[] {
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing — the entry needs 3 or 4 screenshots.');
    return [];
  }
  const names = readdirSync(shotsDir)
    .filter((n) => !n.startsWith('.') && statSync(join(shotsDir, n)).isFile())
    .sort();
  if (names.length < SHOT_MIN_COUNT) problems.push(`screenshots/ holds ${names.length} image(s); at least ${SHOT_MIN_COUNT} are required.`);
  if (names.length > SHOT_MAX_COUNT) problems.push(`screenshots/ holds ${names.length} images; at most ${SHOT_MAX_COUNT} are allowed.`);
  const shots: ShotInfo[] = [];
  for (const name of names) {
    const full = join(shotsDir, name);
    const bytes = statSync(full).size;
    if (bytes > SHOT_MAX_BYTES) problems.push(`screenshots/${name} is ${humanBytes(bytes)} (max ${humanBytes(SHOT_MAX_BYTES)}).`);
    const dims = imageSize(readFileSync(full));
    if (!dims) {
      problems.push(`screenshots/${name} is neither a PNG nor a JPEG.`);
      continue;
    }
    const longSide = Math.max(dims.width, dims.height);
    const shortSide = Math.min(dims.width, dims.height);
    if (longSide > SHOT_MAX_LONG_SIDE) problems.push(`screenshots/${name} is ${dims.width}x${dims.height}; the long side must be at most ${SHOT_MAX_LONG_SIDE} px.`);
    if (shortSide < SHOT_MIN_SHORT_SIDE) problems.push(`screenshots/${name} is ${dims.width}x${dims.height}; the short side must be at least ${SHOT_MIN_SHORT_SIDE} px.`);
    shots.push({ name, bytes, width: dims.width, height: dims.height });
    console.log(`  screenshots/${name}: ${dims.kind} ${dims.width}x${dims.height}, ${humanBytes(bytes)}${name === names[0] ? ' (cover)' : ''}`);
  }
  return shots;
}

function main(): void {
  const problems: string[] = [];
  console.log('Ember Ridge Grand Prix — assembling the submission bundle');
  console.log(`source: ${REPO_ROOT}`);
  console.log(`output: ${OUT_DIR}`);

  const gameFiles = checkGameSource(problems);
  const shots = checkShotsSource(problems);
  if (problems.length > 0) {
    for (const p of problems) console.error(`main.ts: ${p}`);
    process.exitCode = 1;
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  cpSync(join(REPO_ROOT, 'game'), join(OUT_DIR, 'game'), { recursive: true });
  mkdirSync(join(OUT_DIR, 'screenshots'), { recursive: true });
  cpSync(join(REPO_ROOT, 'screenshots'), join(OUT_DIR, 'screenshots'), { recursive: true });

  // Re-check the copied tree instead of trusting the copy.
  const copiedGame = listTree(join(OUT_DIR, 'game'));
  if (copiedGame.length !== gameFiles.length) {
    console.error(`main.ts: copied game/ has ${copiedGame.length} files, expected ${gameFiles.length}.`);
    process.exitCode = 1;
    return;
  }
  const copiedShots = readdirSync(join(OUT_DIR, 'screenshots')).filter((n) => !n.startsWith('.')).sort();
  if (copiedShots.length !== shots.length) {
    console.error(`main.ts: copied screenshots/ has ${copiedShots.length} files, expected ${shots.length}.`);
    process.exitCode = 1;
    return;
  }

  const caps: DossierCaps = {
    text_max_bytes: DOSSIER_TEXT_BUDGET,
    screenshots: { max: SHOT_MAX_COUNT, max_bytes: SHOT_MAX_BYTES },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  };
  let dossierBytes: Uint8Array;
  try {
    dossierBytes = buildDossier(OUT_DIR, caps);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: the dossier was refused: ${err.message}`);
    } else {
      throw err;
    }
    process.exitCode = 1;
    return;
  }
  writeFileSync(join(OUT_DIR, 'dossier.json'), dossierBytes);

  // Read the dossier back and confirm it describes this entry.
  const dossierPath = join(OUT_DIR, 'dossier.json');
  const doc = JSON.parse(readFileSync(dossierPath, 'utf8')) as {
    schema?: unknown;
    cover?: unknown;
    text?: unknown;
    images?: unknown;
  };
  const dossierProblems: string[] = [];
  if (doc.schema !== DOSSIER_SCHEMA) dossierProblems.push(`dossier schema is ${JSON.stringify(doc.schema)}, expected ${JSON.stringify(DOSSIER_SCHEMA)}.`);
  if (!Array.isArray(doc.images)) dossierProblems.push('dossier has no images array.');
  else if (doc.images.length !== shots.length) dossierProblems.push(`dossier lists ${doc.images.length} images but screenshots/ holds ${shots.length}.`);
  if (typeof doc.cover !== 'number' || doc.cover < 0 || doc.cover >= shots.length) dossierProblems.push(`dossier cover index is ${JSON.stringify(doc.cover)}; expected 0..${shots.length - 1}.`);
  if (typeof doc.text !== 'string' || doc.text.length === 0) dossierProblems.push('dossier text is empty.');
  if (dossierProblems.length > 0) {
    for (const p of dossierProblems) console.error(`main.ts: ${p}`);
    process.exitCode = 1;
    return;
  }

  console.log('--- build summary ---');
  console.log(`game files copied: ${copiedGame.length}`);
  console.log(`screenshots copied: ${shots.length} (cover: ${shots[0]?.name})`);
  console.log(`dossier: ${humanBytes(statSync(dossierPath).size)}, schema ${String(doc.schema)}, ${Array.isArray(doc.images) ? doc.images.length : 0} images`);
  console.log('build OK');
}

main();
