/**
 * House Call — curling game package validator / manifest generator.
 *
 * Run with Node.js 22.18+ (native TypeScript type-stripping):
 *   node main.ts
 *
 * Verifies the submission package is complete and self-contained:
 *   - game/index.html exists and references no external resources
 *     (the game must play offline, straight from file://)
 *   - screenshots/ holds 3-4 real PNG captures within size limits
 *   - README.md, LICENSE and transcripts/ are present
 * Then writes a machine-readable manifest to out/result.json.
 * Exits non-zero if any check fails.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const root: string = dirname(fileURLToPath(import.meta.url));

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

const checks: Check[] = [];
function check(name: string, ok: boolean, detail: string): void {
  checks.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`);
}

// ---- game/index.html: present, sizeable, fully offline ----
const gamePath = join(root, "game", "index.html");
const gameExists = existsSync(gamePath);
check("game/index.html exists", gameExists, gameExists ? `${statSync(gamePath).size} bytes` : "missing");

let externalRefs: string[] = [];
if (gameExists) {
  const html = readFileSync(gamePath, "utf8");
  const patterns: RegExp[] = [
    /<script[^>]+src\s*=/gi,
    /<link[^>]+href\s*=/gi,
    /<img[^>]+src\s*=\s*["']https?:/gi,
    /@import\s/gi,
    /url\(\s*["']?https?:/gi,
    /\bfetch\s*\(/g,
    /XMLHttpRequest/g,
    /WebSocket/g,
  ];
  for (const p of patterns) {
    const hits = html.match(p);
    if (hits) externalRefs.push(...hits);
  }
  check("game is offline (no external resources / network calls)",
    externalRefs.length === 0,
    externalRefs.length === 0 ? "single self-contained file" : `found: ${externalRefs.join(", ")}`);
  check("game has a canvas and a title",
    /<canvas/.test(html) && /<title>[^<]+<\/title>/.test(html),
    (html.match(/<title>([^<]+)<\/title>/) ?? [])[1] ?? "no title");
}

// ---- screenshots/: 3-4 PNGs, long side <= 1280, short side >= 480, <= 256 KiB ----
interface ShotInfo { file: string; width: number; height: number; bytes: number }
const shots: ShotInfo[] = [];
const shotsDir = join(root, "screenshots");
if (existsSync(shotsDir)) {
  for (const file of readdirSync(shotsDir).filter(f => f.toLowerCase().endsWith(".png")).sort()) {
    const buf = readFileSync(join(shotsDir, file));
    const isPng = buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47;
    const width = isPng ? buf.readUInt32BE(16) : 0;
    const height = isPng ? buf.readUInt32BE(20) : 0;
    shots.push({ file, width, height, bytes: buf.length });
  }
}
check("screenshots count is 3-4", shots.length >= 3 && shots.length <= 4, `${shots.length} PNG files`);
for (const s of shots) {
  const long = Math.max(s.width, s.height), short = Math.min(s.width, s.height);
  check(`screenshot ${s.file}`,
    s.width > 0 && long <= 1280 && short >= 480 && s.bytes <= 256 * 1024,
    `${s.width}x${s.height}, ${s.bytes} bytes`);
}

// ---- docs / license / transcripts ----
for (const rel of ["README.md", "LICENSE"]) {
  const p = join(root, rel);
  check(`${rel} exists`, existsSync(p), existsSync(p) ? `${statSync(p).size} bytes` : "missing");
}
const transcriptsDir = join(root, "transcripts");
const transcripts = existsSync(transcriptsDir)
  ? readdirSync(transcriptsDir).filter(f => f.endsWith(".md"))
  : [];
check("transcripts/ has at least one session record",
  transcripts.length >= 1, transcripts.join(", ") || "none");

// ---- write manifest ----
const ok = checks.every(c => c.ok);
const result = {
  game: "House Call — Curling",
  generatedAt: new Date().toISOString(),
  node: process.version,
  ok,
  entry: "game/index.html",
  screenshots: shots,
  transcripts,
  checks,
};
// The grader runs with a read-only filesystem outside /output, so writing the
// manifest beside the repository may fail there; it is only a local report.
try {
  mkdirSync(join(root, "out"), { recursive: true });
  writeFileSync(join(root, "out", "result.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(`\nWrote out/result.json — ${checks.filter(c => c.ok).length}/${checks.length} checks passed.`);
} catch {
  console.log(`\n${checks.filter(c => c.ok).length}/${checks.length} checks passed (manifest not written: read-only filesystem).`);
}
if (!ok) process.exit(1);

// ---- hand the game in: copy game/ + screenshots/ to the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and write dossier.json
// with the vendored make.fun library, byte for byte as the gate rebuilds it.
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
cpSync(join(root, "game"), join(outDir, "game"), { recursive: true });
mkdirSync(join(outDir, "screenshots"), { recursive: true });
if (existsSync(shotsDir)) {
  cpSync(shotsDir, join(outDir, "screenshots"), { recursive: true });
}
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
writeFileSync(join(outDir, "dossier.json"), buildDossier(outDir, caps));
console.log(`Wrote ${join(outDir, "dossier.json")}`);
