// Shared per-test run history + export helpers used by TestShell.
// Persists a lightweight record of every finished run in localStorage so
// each test can show a "Recent runs" list and export it as JSON/CSV.

import type { ScoreExtras } from "@/lib/scores";
import { SCORE_META, getScoreMeta } from "@/lib/score-metadata";

export const HISTORY_MAX = 10;

/** Legacy per-test localStorage keys from earlier versions. Removed on load. */
const LEGACY_KEYS = ["aim-trainer:history"];

export type RunRecord = {
  at: string; // ISO timestamp
  score: number;
  unit?: string;
  higherIsBetter: boolean;
  formatted?: string; // pre-formatted display string, e.g. "312 ms/target"
  extras?: ScoreExtras;
  /** testId the record was recorded for. Used to reject mismatched rows. */
  testId?: string;
};

export const runsKey = (testId: string) => `test-history:${testId}`;

/**
 * Validate a persisted record against the expected test's schema. Rejects
 * rows written for a different test (wrong testId / unit / direction) or
 * rows that don't parse as a run record. Prevents cross-game leakage if a
 * key was ever mis-keyed or manually edited.
 */
function isValidFor(testId: string, r: unknown): r is RunRecord {
  if (!r || typeof r !== "object") return false;
  const rec = r as Partial<RunRecord>;
  if (typeof rec.at !== "string") return false;
  if (typeof rec.score !== "number" || !Number.isFinite(rec.score)) return false;
  if (typeof rec.higherIsBetter !== "boolean") return false;
  if (rec.testId != null && rec.testId !== testId) return false;
  const meta = getScoreMeta(testId);
  if (meta) {
    if (rec.higherIsBetter !== meta.higherIsBetter) return false;
    if (rec.unit != null && rec.unit !== meta.unit) return false;
  }
  return true;
}

/** One-time-per-load cleanup of legacy and unknown-test history keys. */
let cleanedUp = false;
function cleanupStrayKeys() {
  if (cleanedUp || typeof window === "undefined") return;
  cleanedUp = true;
  try {
    const known = new Set(Object.keys(SCORE_META).map(runsKey));
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (LEGACY_KEYS.includes(k)) toRemove.push(k);
      else if (k.startsWith("test-history:") && !known.has(k)) toRemove.push(k);
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export function loadRuns(testId: string): RunRecord[] {
  if (typeof window === "undefined") return [];
  cleanupStrayKeys();
  try {
    const raw = window.localStorage.getItem(runsKey(testId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = (parsed as unknown[]).filter((r) => isValidFor(testId, r)) as RunRecord[];
    const trimmed = valid.slice(0, HISTORY_MAX);
    // If we dropped mismatched rows, rewrite the key so they don't linger.
    if (trimmed.length !== (parsed as unknown[]).length) saveRuns(testId, trimmed);
    return trimmed;
  } catch {
    return [];
  }
}

export function saveRuns(testId: string, runs: RunRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      runsKey(testId),
      JSON.stringify(runs.slice(0, HISTORY_MAX)),
    );
  } catch {
    /* ignore quota / privacy-mode errors */
  }
}

/** Append a run to the front of the on-device history and persist. */
export function appendRun(testId: string, record: RunRecord): RunRecord[] {
  const stamped: RunRecord = { ...record, testId };
  const next = [stamped, ...loadRuns(testId)].slice(0, HISTORY_MAX);
  saveRuns(testId, next);
  return next;
}

/** Best score across a run history (respecting direction). */
export function bestOf(runs: RunRecord[]): number | null {
  if (runs.length === 0) return null;
  const higher = runs[0].higherIsBetter;
  return runs.reduce(
    (acc, r) => (acc == null ? r.score : higher ? Math.max(acc, r.score) : Math.min(acc, r.score)),
    null as number | null,
  );
}

/** Trigger a client-side download of a text blob. */
export function downloadBlob(filename: string, content: string, mime: string) {
  if (typeof window === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Compact filename-safe timestamp: 20260707-153012. */
export function fileStamp(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

/**
 * Canonical export schema shared by JSON and CSV exports across every test.
 * Bumping this signals a breaking change to downstream consumers.
 */
export const EXPORT_SCHEMA_VERSION = 1;

/** Ordered column keys for the CSV row body. Kept in sync with StandardRun. */
export const EXPORT_COLUMNS = [
  "run",
  "test_id",
  "at",
  "score",
  "unit",
  "higher_is_better",
  "formatted",
  "extras",
] as const;

export interface StandardRun {
  run: number; // 1-based row index (1 = newest)
  test_id: string;
  at: string; // ISO timestamp
  score: number;
  unit: string; // empty string when a test has no unit
  higher_is_better: boolean;
  formatted: string; // empty string when no pre-formatted display exists
  extras: ScoreExtras | Record<string, never>; // {} when absent
}

/** Normalize a stored RunRecord into the canonical export shape. */
function toStandardRun(testId: string, r: RunRecord, index: number): StandardRun {
  const meta = getScoreMeta(testId);
  return {
    run: index + 1,
    test_id: r.testId ?? testId,
    at: r.at,
    score: r.score,
    unit: r.unit ?? meta?.unit ?? "",
    higher_is_better: r.higherIsBetter,
    formatted: r.formatted ?? meta?.format(r.score, r.extras) ?? "",
    extras: r.extras ?? {},
  };
}

function csvEscape(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function cellFor(row: StandardRun, key: (typeof EXPORT_COLUMNS)[number]): string {
  switch (key) {
    case "run":
      return String(row.run);
    case "test_id":
      return csvEscape(row.test_id);
    case "at":
      return row.at;
    case "score":
      return String(row.score);
    case "unit":
      return csvEscape(row.unit);
    case "higher_is_better":
      return row.higher_is_better ? "true" : "false";
    case "formatted":
      return csvEscape(row.formatted);
    case "extras":
      return csvEscape(JSON.stringify(row.extras));
  }
}

/** Serialize runs as a standardized CSV with a fixed column order. */
export function runsToCsv(testId: string, runs: RunRecord[]): string {
  const lines: string[] = [];
  lines.push(`# schema_version=${EXPORT_SCHEMA_VERSION} test=${testId} exported_at=${new Date().toISOString()}`);
  lines.push(EXPORT_COLUMNS.join(","));
  runs.forEach((r, i) => {
    const std = toStandardRun(testId, r, i);
    lines.push(EXPORT_COLUMNS.map((k) => cellFor(std, k)).join(","));
  });
  return lines.join("\n");
}

/** Serialize runs as a standardized JSON envelope with the same field shape. */
export function runsToJson(testId: string, runs: RunRecord[]): string {
  const payload = {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    testId,
    exportedAt: new Date().toISOString(),
    runs: runs.map((r, i) => toStandardRun(testId, r, i)),
  };
  return JSON.stringify(payload, null, 2);
}
