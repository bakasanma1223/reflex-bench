// Soft anti-cheat: check that a score's submission timing is plausible given
// when the test was started. Compares the score against the most recent
// `test_started` event for this user+test and rejects submissions whose
// elapsed wall-clock time is inconsistent with the score.
//
// This is defense-in-depth, not authoritative — a determined attacker can
// forge events. Reject SILENTLY on inconsistency; never surface a UX error.

import { supabase } from "@/integrations/supabase/client";

/** Per-test plausible bounds for elapsed ms between test_started and submit. */
interface Bounds {
  /** Absolute min elapsed time from test_started to a valid submission. */
  minMs: number;
  /** Absolute max — anything older is a stale/dangling session. */
  maxMs: number;
  /**
   * Optional score-derived floor. Returns the minimum elapsed ms required
   * given the submitted score (e.g. reaction time × rounds).
   */
  scoreFloorMs?: (score: number) => number;
}

const THIRTY_MIN = 30 * 60 * 1000;

const BOUNDS: Record<string, Bounds> = {
  "reaction-time": {
    // 5 rounds averaged; each round has a 1.5–3s wait + user reaction.
    // Realistic minimum ≈ 5 × (1500 + score) with some overhead.
    minMs: 5 * 1500,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (s) => 5 * (1400 + s),
  },
  "aim-trainer": {
    // 30 targets; even a superhuman ~200ms/target ≈ 6s total.
    minMs: 3_000,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (s) => 30 * Math.max(120, s - 40),
  },
  "sequence-memory": {
    // Each level plays back N tiles at ~600ms then waits for input.
    minMs: 2_000,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (level) => level * 800,
  },
  "visual-memory": {
    minMs: 2_000,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (level) => level * 1_500,
  },
  "number-memory": {
    // Each digit shown ~1s + recall time.
    minMs: 3_000,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (digits) => digits * 1_500,
  },
  "verbal-memory": {
    // ~1s per word minimum realistically.
    minMs: 3_000,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (words) => words * 500,
  },
  "chimp-test": {
    minMs: 2_000,
    maxMs: THIRTY_MIN,
    scoreFloorMs: (tiles) => tiles * 500,
  },
  "typing-test": {
    // Timed 60s test — a submission before ~10s is not plausible.
    minMs: 10_000,
    maxMs: THIRTY_MIN,
  },
};

/**
 * Returns true when the elapsed time between the most recent `test_started`
 * event and now is consistent with the submitted score. Missing events, DB
 * errors, or unknown tests are treated as "plausible" — we only reject when
 * we have positive evidence of inconsistency.
 */
export async function isScoreTimingPlausible(
  userId: string,
  testId: string,
  score: number,
  now: number = Date.now(),
): Promise<boolean> {
  const bounds = BOUNDS[testId];
  if (!bounds) return true;

  const { data, error } = await supabase
    .from("events")
    .select("created_at, event_type")
    .eq("user_id", userId)
    .eq("test_id", testId)
    .in("event_type", ["test_started", "test_abandoned", "test_completed"])
    .order("created_at", { ascending: false })
    .limit(5);

  // On error / no data, don't punish the user — fail open.
  if (error || !data || data.length === 0) return true;

  // Find the most recent test_started that isn't superseded by an abandon.
  const latestStarted = data.find((r) => r.event_type === "test_started");
  if (!latestStarted) return true;

  // If the user explicitly abandoned after that start, no active session
  // exists — treat the submission as unrelated and fail open.
  const latestAbandon = data.find(
    (r) =>
      r.event_type === "test_abandoned" &&
      new Date(r.created_at).getTime() >
        new Date(latestStarted.created_at).getTime(),
  );
  if (latestAbandon) return true;

  const elapsed = now - new Date(latestStarted.created_at).getTime();
  if (!Number.isFinite(elapsed) || elapsed < 0) return true;

  if (elapsed < bounds.minMs) return false;
  if (elapsed > bounds.maxMs) return false;

  if (bounds.scoreFloorMs) {
    const floor = bounds.scoreFloorMs(score);
    if (Number.isFinite(floor) && elapsed < floor) return false;
  }

  return true;
}
