import { describe, it, expect } from "vitest";
import { isScoreWithinBounds, SCORE_BOUNDS } from "@/lib/score-bounds";

describe("isScoreWithinBounds", () => {
  it("accepts scores at the boundary", () => {
    for (const [testId, { min, max }] of Object.entries(SCORE_BOUNDS)) {
      expect(isScoreWithinBounds(testId, min)).toBe(true);
      expect(isScoreWithinBounds(testId, max)).toBe(true);
    }
  });

  it("rejects scores below the minimum", () => {
    expect(isScoreWithinBounds("reaction-time", 79)).toBe(false);
    expect(isScoreWithinBounds("chimp-test", 0)).toBe(false);
    expect(isScoreWithinBounds("typing-test", 0)).toBe(false);
  });

  it("rejects scores above the maximum", () => {
    expect(isScoreWithinBounds("reaction-time", 3001)).toBe(false);
    expect(isScoreWithinBounds("chimp-test", 31)).toBe(false); // grid is 6x5 = 30
    expect(isScoreWithinBounds("typing-test", 251)).toBe(false); // no human types >220
  });

  it("rejects unknown test ids", () => {
    expect(isScoreWithinBounds("not-a-test", 100)).toBe(false);
  });

  it("rejects non-finite values", () => {
    expect(isScoreWithinBounds("reaction-time", NaN)).toBe(false);
    expect(isScoreWithinBounds("reaction-time", Infinity)).toBe(false);
  });

  it("covers all 8 tests", () => {
    // If a test is added and bounds aren't, the migration and the client
    // fall out of sync. Assert the surface here so we catch it.
    expect(Object.keys(SCORE_BOUNDS).sort()).toEqual(
      [
        "aim-trainer",
        "chimp-test",
        "number-memory",
        "reaction-time",
        "sequence-memory",
        "typing-test",
        "verbal-memory",
        "visual-memory",
      ].sort(),
    );
  });
});
