import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { LabBundle } from "./types";
import { SEED_LABS } from "./seeds";
import { verifyLab } from "./simulate-server";
// Labs generated during development, bundled into the repo so every
// deployment ships the same gallery instantly (zero API calls to
// browse). Disk copies (regenerations) override these by id.
import bundled0905 from "./bundled-labs/arxiv-0905-3728.json";
import bundled1708 from "./bundled-labs/arxiv-1708-05296.json";
import bundled2010 from "./bundled-labs/arxiv-2010-07000.json";
import bundled2301 from "./bundled-labs/arxiv-2301-04355.json";
import bundled0c3d from "./bundled-labs/upload-0c3d6909.json";
import bundled4c4d from "./bundled-labs/upload-4c4d49be.json";
import bundledA010 from "./bundled-labs/upload-a010e63a.json";
import bundledCb2f from "./bundled-labs/upload-cb2f72bc.json";
import bundled1cb2 from "./bundled-labs/upload-1cb2d0ec.json";
import bundled1502 from "./bundled-labs/arxiv-1502-02444.json";

const BUNDLED_LABS = [
  bundled0905,
  bundled1708,
  bundled2010,
  bundled2301,
  bundled0c3d,
  bundled4c4d,
  bundledA010,
  bundledCb2f,
  bundled1cb2,
  bundled1502,
] as unknown as LabBundle[];

/**
 * Lab store — seeds (static) + generated labs persisted to disk.
 *
 * Disk persistence matters: Next/Turbopack can load separate module
 * instances for route handlers vs pages, so a module-level Map alone
 * is NOT reliably shared between /api/generate and /lab/[id].
 * Each generated lab is one JSON file under .paperlab-labs/
 * (gitignored). Swap for Firestore/Blob in production — LabBundle is
 * already plain serializable data.
 */
const DIR = path.join(process.cwd(), ".paperlab-labs");
const memory = new Map<string, LabBundle>();

function ensureDir() {
  try {
    mkdirSync(DIR, { recursive: true });
  } catch {
    /* read-only fs (some serverless envs) — memory fallback still works
       within a single bundle instance */
  }
}

function diskPath(id: string): string {
  return path.join(DIR, `${id.replace(/[^a-zA-Z0-9-_]/g, "-")}.json`);
}

function loadFromDisk(id: string): LabBundle | null {
  try {
    const raw = readFileSync(diskPath(id), "utf8");
    return JSON.parse(raw) as LabBundle;
  } catch {
    return null;
  }
}

function loadAllFromDisk(): LabBundle[] {
  try {
    ensureDir();
    return readdirSync(DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => {
        try {
          return JSON.parse(readFileSync(path.join(DIR, f), "utf8")) as LabBundle;
        } catch {
          return null;
        }
      })
      .filter((l): l is LabBundle => l !== null);
  } catch {
    return [];
  }
}

function ensureVerified(lab: LabBundle): LabBundle {
  if (lab.verification) return lab;
  try {
    const report = verifyLab(
      lab.simulatorCode,
      lab.manifest,
      lab.extraction.claims,
      1,
    );
    // Deterministic timestamp: new Date() during static prerender is
    // rejected by Cache Components; seeds carry a fixed createdAt.
    lab.verification = { ...report, generatedAt: lab.createdAt };
  } catch {
    lab.verification = {
      rows: [],
      passedCount: 0,
      total: 0,
      attempts: 1,
      generatedAt: lab.createdAt,
    };
  }
  return lab;
}

export function getLab(id: string): LabBundle | null {
  const seed = SEED_LABS.find((l) => l.id === id);
  if (seed) return ensureVerified(seed);
  const inMemory = memory.get(id);
  if (inMemory) return ensureVerified(inMemory);
  const disk = loadFromDisk(id);
  if (disk) {
    memory.set(id, disk);
    return ensureVerified(disk);
  }
  const bundled = BUNDLED_LABS.find((l) => l.id === id);
  return bundled ? ensureVerified(bundled) : null;
}

export function listLabs(): LabBundle[] {
  const byId = new Map<string, LabBundle>();
  for (const seed of SEED_LABS) byId.set(seed.id, ensureVerified(seed));
  for (const lab of BUNDLED_LABS) byId.set(lab.id, ensureVerified(lab));
  for (const lab of loadAllFromDisk()) byId.set(lab.id, ensureVerified(lab));
  for (const lab of memory.values()) byId.set(lab.id, ensureVerified(lab));
  return [...byId.values()].sort((a, b) =>
    a.createdAt < b.createdAt ? 1 : -1,
  );
}

export function saveLab(lab: LabBundle): LabBundle {
  const verified = ensureVerified(lab);
  memory.set(verified.id, verified);
  try {
    ensureDir();
    writeFileSync(diskPath(verified.id), JSON.stringify(verified, null, 2), "utf8");
  } catch {
    /* memory copy still serves this bundle instance */
  }
  return verified;
}
