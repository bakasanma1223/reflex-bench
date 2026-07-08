import { TESTS, type ReflexTest } from "./tests";
import type { ScoreRow } from "./scores";

/** UTC date key `YYYY-MM-DD` — same wall clock for every player worldwide. */
export function getDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Deterministic hash of a date key → index into TESTS. Same date returns the
 * same test for every player. FNV-1a keeps this a one-liner and stable across
 * runtimes (no crypto, no Math.random).
 */
function hashString(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/** The single test that everyone plays for the given UTC day. */
export function getDailyTest(date: Date = new Date()): ReflexTest {
  const idx = hashString(getDateKey(date)) % TESTS.length;
  return TESTS[idx];
}

/** Parse a score row's created_at to its UTC date key. */
function scoreDateKey(iso: string): string {
  return iso.slice(0, 10);
}

/**
 * True if the user has already played today's daily challenge (any score
 * for today's test, submitted on today's UTC date).
 */
export function hasCompletedToday(
  scores: Pick<ScoreRow, "test_id" | "created_at">[],
  today: Date = new Date(),
): boolean {
  const key = getDateKey(today);
  const daily = getDailyTest(today).id;
  return scores.some(
    (s) => s.test_id === daily && scoreDateKey(s.created_at) === key,
  );
}

/**
 * Consecutive-day streak ending today (or yesterday if today isn't done yet).
 * A day counts if the user submitted a score for THAT day's daily test on
 * THAT UTC date. Streak stops at the first missed day.
 */
export function computeDailyStreak(
  scores: Pick<ScoreRow, "test_id" | "created_at">[],
  today: Date = new Date(),
): number {
  // Bucket by date for O(1) lookups.
  const byDate = new Map<string, Set<string>>();
  for (const s of scores) {
    const k = scoreDateKey(s.created_at);
    let bucket = byDate.get(k);
    if (!bucket) {
      bucket = new Set();
      byDate.set(k, bucket);
    }
    bucket.add(s.test_id);
  }

  let streak = 0;
  const cursor = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  // If today isn't done yet, start counting from yesterday so an unfinished
  // "today" doesn't break an otherwise-active streak.
  const todayKey = getDateKey(cursor);
  const todayTest = getDailyTest(cursor).id;
  if (!byDate.get(todayKey)?.has(todayTest)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  // Walk backwards day by day.
  // Cap at 365 iterations as a safety net.
  for (let i = 0; i < 365; i++) {
    const k = getDateKey(cursor);
    const testForDay = getDailyTest(cursor).id;
    if (byDate.get(k)?.has(testForDay)) {
      streak += 1;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}
