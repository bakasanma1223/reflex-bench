import { describe, it, expect } from "vitest";
import {
  reactionTimeMs,
  computeTypingScore,
  nextChimpRound,
} from "@/lib/scoring";

describe("reactionTimeMs", () => {
  it("rounds to nearest ms", () => {
    expect(reactionTimeMs(1000, 1250.4)).toBe(250);
    expect(reactionTimeMs(1000, 1250.6)).toBe(251);
  });

  it("handles zero elapsed", () => {
    expect(reactionTimeMs(500, 500)).toBe(0);
  });

  it("works with performance.now-style fractional inputs", () => {
    expect(reactionTimeMs(12345.678, 12678.912)).toBe(333);
  });
});

describe("computeTypingScore", () => {
  it("computes 60 wpm at 300 correct chars in 60s, 100% accuracy", () => {
    // 300 chars / 5 = 60 words in 1 minute → 60 wpm
    const r = computeTypingScore(300, 300, 60_000);
    expect(r.wpm).toBe(60);
    expect(r.accuracy).toBe(100);
  });

  it("caps accuracy at [0, 100]", () => {
    const r = computeTypingScore(50, 100, 30_000);
    expect(r.accuracy).toBe(50);
  });

  it("returns zeros on degenerate input", () => {
    expect(computeTypingScore(0, 0, 0)).toEqual({ wpm: 0, accuracy: 0 });
    expect(computeTypingScore(10, 10, 0)).toEqual({ wpm: 0, accuracy: 0 });
    expect(computeTypingScore(0, 0, 5000)).toEqual({ wpm: 0, accuracy: 0 });
  });

  it("keeps WPM to one decimal", () => {
    // 25 chars in 15s → 5 words / 0.25 min = 20.0 wpm
    const r = computeTypingScore(25, 25, 15_000);
    expect(r.wpm).toBeCloseTo(20, 1);
    // Ensure it's rounded to one decimal (no long float tail)
    expect(r.wpm.toString().split(".")[1]?.length ?? 0).toBeLessThanOrEqual(1);
  });
});

describe("nextChimpRound", () => {
  it("advances on correct-last below the cap", () => {
    expect(nextChimpRound(4, "correct-last")).toEqual({
      kind: "advance",
      nextCount: 5,
    });
  });

  it("maxes out when clearing the final level", () => {
    expect(nextChimpRound(30, "correct-last")).toEqual({
      kind: "max-out",
      reached: 30,
    });
  });

  it("respects a custom cap", () => {
    expect(nextChimpRound(10, "correct-last", 10)).toEqual({
      kind: "max-out",
      reached: 10,
    });
    expect(nextChimpRound(9, "correct-last", 10)).toEqual({
      kind: "advance",
      nextCount: 10,
    });
  });

  it("game-over reports the last completed level", () => {
    expect(nextChimpRound(8, "wrong")).toEqual({
      kind: "game-over",
      reached: 7,
    });
  });

  it("game-over on round 1 reports 0", () => {
    expect(nextChimpRound(1, "wrong")).toEqual({
      kind: "game-over",
      reached: 0,
    });
  });
});
