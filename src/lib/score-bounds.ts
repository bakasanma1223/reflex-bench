// Per-test score bounds — MUST stay in sync with the CHECK constraint
// `scores_within_bounds` on public.scores. If you change a range here,
// change the migration too (and vice versa).
export const SCORE_BOUNDS: Record<string, { min: number; max: number }> = {
  "reaction-time": { min: 80, max: 3000 },
  "aim-trainer": { min: 100, max: 5000 },
  "sequence-memory": { min: 1, max: 60 },
  "number-memory": { min: 1, max: 50 },
  "verbal-memory": { min: 1, max: 500 },
  "chimp-test": { min: 1, max: 30 },
  "visual-memory": { min: 1, max: 60 },
  "typing-test": { min: 1, max: 250 },
  "click-speed": { min: 1, max: 20 },
  "stroop-test": { min: 200, max: 3000 },
  "go-no-go": { min: 0, max: 100 },
  "n-back": { min: 0, max: 100 },
  "math-reflex": { min: 1, max: 100 },
  "flanker-test": { min: 200, max: 3000 },
  "audio-reaction-time": { min: 60, max: 3000 },
};

/** True if `score` falls inside the allowed range for `testId`. */
export function isScoreWithinBounds(testId: string, score: number): boolean {
  const b = SCORE_BOUNDS[testId];
  if (!b) return false;
  if (!Number.isFinite(score)) return false;
  return score >= b.min && score <= b.max;
}
