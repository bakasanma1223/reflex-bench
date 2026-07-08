import { supabase } from "@/integrations/supabase/client";
import { getScoreMeta } from "./score-metadata";
import { isScoreTimingPlausible } from "./score-plausibility";

const LAST_SCORE_KEY = "reflexbench:last-score";

export interface StoredLastScore {
  testId: string;
  score: number;
  createdAt: string;
}

export interface LeaderboardRow {
  id: string;
  user_id: string | null;
  score: number;
  created_at: string;
  username: string | null;
  n_level: number | null;
}

export interface ScoreRow {
  id: string;
  user_id: string | null;
  test_id: string;
  score: number;
  metric_unit: string;
  higher_is_better: boolean;
  created_at: string;
  n_level: number | null;
}

/** Optional per-test metadata persisted alongside a score. */
export interface ScoreExtras {
  n_level?: number;
}

/**
 * Persist a completed test result.
 * - Signed in → insert into `scores` (RLS scopes to the current user).
 * - Signed out → save the last result to localStorage only.
 * Returns `true` if the row was written to the database.
 */
export async function saveScore(
  testId: string,
  score: number,
  extras?: ScoreExtras,
): Promise<boolean> {
  const meta = getScoreMeta(testId);
  if (!meta || !Number.isFinite(score)) return false;

  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user.id ?? null;

  if (userId) {
    // Soft anti-cheat: verify the score's timing is consistent with the
    // most recent test_started event. Silent-reject on inconsistency so a
    // legitimate user never sees an error; a tampered client just doesn't
    // save. Errors during the check fail open.
    try {
      const plausible = await isScoreTimingPlausible(userId, testId, score);
      if (!plausible) return false;
    } catch {
      /* fail open — don't block legitimate submissions on lookup errors */
    }

    const { error } = await supabase.from("scores").insert({
      user_id: userId,
      test_id: testId,
      score,
      metric_unit: meta.unit,
      higher_is_better: meta.higherIsBetter,
      n_level: extras?.n_level ?? null,
    });
    if (error) {
      console.error("Failed to save score", error);
      return false;
    }
    return true;
  }

  // Anonymous — keep only the most recent result.
  if (typeof window !== "undefined") {
    const payload: StoredLastScore = {
      testId,
      score,
      createdAt: new Date().toISOString(),
    };
    try {
      window.localStorage.setItem(LAST_SCORE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore quota errors */
    }
  }
  return false;
}

export function readLastLocalScore(): StoredLastScore | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_SCORE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredLastScore;
  } catch {
    return null;
  }
}

export interface LeaderboardResult {
  top: LeaderboardRow[];
  /** Signed-in user's best + rank, only set when they exist and are OUTSIDE the visible top. */
  me: { rank: number; score: number } | null;
}

/**
 * Best score per user for a test, ranked. Returns the visible top N and, if
 * the current user is outside that window, their global rank + best.
 *
 * We fetch a wide batch and dedupe client-side to "best score per user_id"
 * so one person's repeat attempts can't crowd the top 10.
 */
export async function fetchLeaderboard(
  testId: string,
  limit = 10,
  currentUserId?: string | null,
): Promise<LeaderboardResult> {
  const meta = getScoreMeta(testId);
  if (!meta) return { top: [], me: null };

  // Pull a wide slice ordered by score direction — the best row per user
  // is guaranteed to appear first for that user in this ordering.
  const { data, error } = await supabase
    .from("scores")
    .select("id, user_id, score, created_at, n_level")
    .eq("test_id", testId)
    .order("score", { ascending: !meta.higherIsBetter })
    .order("created_at", { ascending: true })
    .limit(1000);

  if (error || !data) return { top: [], me: null };

  // Dedupe: first row per user_id is their best (rows without a user_id
  // — legacy anonymous — are treated as independent entries).
  const seen = new Set<string>();
  const bestPerUser: typeof data = [];
  for (const row of data) {
    const key = row.user_id ?? `anon:${row.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    bestPerUser.push(row);
  }

  const userIds = Array.from(
    new Set(bestPerUser.map((r) => r.user_id).filter((v): v is string => !!v)),
  );
  let profileMap = new Map<string, string | null>();
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, username")
      .in("id", userIds);
    if (profiles) {
      profileMap = new Map(profiles.map((p) => [p.id, p.username]));
    }
  }

  const ranked: LeaderboardRow[] = bestPerUser.map((row) => ({
    id: row.id,
    user_id: row.user_id,
    score: Number(row.score),
    created_at: row.created_at,
    username: row.user_id ? (profileMap.get(row.user_id) ?? null) : null,
    n_level:
      "n_level" in row && row.n_level != null ? Number(row.n_level) : null,
  }));

  const top = ranked.slice(0, limit);

  let me: LeaderboardResult["me"] = null;
  if (currentUserId) {
    const idx = ranked.findIndex((r) => r.user_id === currentUserId);
    if (idx >= limit) {
      me = { rank: idx + 1, score: ranked[idx].score };
    }
  }

  return { top, me };
}

/** Signed-in user's best score for a test, or null if none. */
export async function fetchUserBestScore(
  testId: string,
  userId: string,
): Promise<number | null> {
  const meta = getScoreMeta(testId);
  if (!meta) return null;
  const { data, error } = await supabase
    .from("scores")
    .select("score")
    .eq("test_id", testId)
    .eq("user_id", userId)
    .order("score", { ascending: !meta.higherIsBetter })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  return Number(data[0].score);
}

/** All scores for the signed-in user. */
export async function fetchUserScores(userId: string): Promise<ScoreRow[]> {
  const { data, error } = await supabase
    .from("scores")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error || !data) return [];
  return data.map((r) => ({
    ...r,
    score: Number(r.score),
    n_level:
      "n_level" in r && r.n_level != null ? Number(r.n_level) : null,
  }));
}
