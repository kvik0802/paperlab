import type { LabBundle } from "./types";
import { SEED_LABS } from "./seeds";
import { verifyLab } from "./simulate-server";

/**
 * In-memory lab store. Seeds are static; generated labs live for the
 * process lifetime (hackathon scope). A production build would swap this
 * for Firestore/Blob persistence keyed by arXiv id — the LabBundle shape
 * is already serializable for that.
 */
const generated = new Map<string, LabBundle>();

function ensureVerified(lab: LabBundle): LabBundle {
  if (lab.verification) return lab;
  try {
    lab.verification = verifyLab(
      lab.simulatorCode,
      lab.manifest,
      lab.extraction.claims,
      1,
    );
  } catch {
    lab.verification = {
      rows: [],
      passedCount: 0,
      total: 0,
      attempts: 1,
      generatedAt: new Date().toISOString(),
    };
  }
  return lab;
}

export function getLab(id: string): LabBundle | null {
  const seed = SEED_LABS.find((l) => l.id === id);
  if (seed) return ensureVerified(seed);
  const lab = generated.get(id);
  return lab ? ensureVerified(lab) : null;
}

export function listLabs(): LabBundle[] {
  return [...SEED_LABS.map(ensureVerified), ...generated.values()].map(
    ensureVerified,
  );
}

export function saveLab(lab: LabBundle): LabBundle {
  generated.set(lab.id, ensureVerified(lab));
  return lab;
}
