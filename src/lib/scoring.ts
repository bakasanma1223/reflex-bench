// Pure scoring helpers extracted so they can be unit-tested independently
// of the React components. The test components inline the same math for
// rendering — these functions document the canonical formulas.

/** Reaction time in whole milliseconds from two performance.now() readings. */
export function reactionTimeMs(startMs: number, endMs: number): number {
  return Math.round(endMs - startMs);
}

export interface TypingResult {
  /** Words per minute, using the standard 5-char word convention. */
  wpm: number;
  /** Accuracy as a 0-100 percentage. */
  accuracy: number;
}

/**
 * Standard typing-test score:
 *   WPM = (correctChars / 5) / minutes
 *   accuracy = correctChars / totalTyped * 100
 * `totalTyped` is the number of keystrokes the user entered (correct +
 * incorrect). Returns zeros for degenerate inputs so callers can render
 * `0 wpm` safely.
 */
export function computeTypingScore(
  correctChars: number,
  totalTyped: number,
  elapsedMs: number,
): TypingResult {
  if (elapsedMs <= 0 || totalTyped <= 0) {
    return { wpm: 0, accuracy: 0 };
  }
  const minutes = elapsedMs / 60_000;
  const wpm = correctChars / 5 / minutes;
  const accuracy = (correctChars / totalTyped) * 100;
  return {
    wpm: Math.round(wpm * 10) / 10, // one decimal
    accuracy: Math.max(0, Math.min(100, accuracy)),
  };
}

/**
 * Chimp Test level progression.
 * Given the current round `count` (number of tiles shown) and the outcome
 * of the round, returns the next state.
 *   - "correct-last": the player just clicked the final tile.
 *   - "wrong":        the player clicked a wrong tile.
 * `maxLevel` is the board capacity (defaults to 30 for a 6×5 grid).
 */
export type ChimpOutcome =
  | { kind: "advance"; nextCount: number }
  | { kind: "max-out"; reached: number }
  | { kind: "game-over"; reached: number };

export function nextChimpRound(
  count: number,
  event: "correct-last" | "wrong",
  maxLevel = 30,
): ChimpOutcome {
  if (event === "wrong") {
    // "Reached" is the last fully completed round, i.e. count-1.
    return { kind: "game-over", reached: Math.max(0, count - 1) };
  }
  if (count >= maxLevel) {
    return { kind: "max-out", reached: maxLevel };
  }
  return { kind: "advance", nextCount: count + 1 };
}
