import { supabase } from "@/integrations/supabase/client";

/**
 * Cognitive Profile — the actual differentiator vs. Human Benchmark.
 *
 * Each test is mapped to one or more of four categories. A user's category
 * score is the average of their per-test percentile ranks (across all
 * players' best scores) for the tests they've played in that category.
 *
 * Tests can appear in multiple categories (e.g. typing-test counts for
 * both Speed and Precision) — the aggregate uses whichever tests the
 * user has actually completed.
 */
export type Category = "Speed" | "Memory" | "Attention" | "Precision";

export const CATEGORIES: Category[] = [
  "Speed",
  "Memory",
  "Attention",
  "Precision",
];

/** test_id → categories that test counts toward. */
export const TEST_CATEGORIES: Record<string, Category[]> = {
  "reaction-time": ["Speed"],
  "audio-reaction-time": ["Speed"],
  "aim-trainer": ["Speed", "Precision"],
  "click-speed": ["Speed"],
  "sequence-memory": ["Memory"],
  "number-memory": ["Memory"],
  "verbal-memory": ["Memory"],
  "visual-memory": ["Memory"],
  "n-back": ["Memory"],
  "stroop-test": ["Attention"],
  "go-no-go": ["Attention"],
  "flanker-test": ["Attention"],
  "typing-test": ["Speed", "Precision"],
};

export const CATEGORY_BLURB: Record<Category, string> = {
  Speed: "How fast you react and respond.",
  Memory: "How much you can hold and recall.",
  Attention: "How well you focus under distraction.",
  Precision: "How accurate and controlled your inputs are.",
};

export interface TestPercentile {
  test_id: string;
  percentile: number; // 0..1
  sample_size: number;
}

export interface CategoryScore {
  category: Category;
  /** Average percentile across played tests in this category (0..1), or null if none played. */
  percentile: number | null;
  /** How many tests in this category the user has completed at least once. */
  played: number;
  /** How many tests are in this category total. */
  total: number;
  /** Per-test breakdown for tooltips / details. */
  tests: TestPercentile[];
}

export interface CognitiveProfile {
  categories: CategoryScore[];
  /** Strongest category (highest percentile) among those with data, or null. */
  strongest: Category | null;
}

/** Fetch the user's per-test percentiles via the SQL function. */
export async function fetchUserPercentiles(
  userId: string,
): Promise<TestPercentile[]> {
  const { data, error } = await supabase.rpc(
    "get_user_cognitive_percentiles",
    { _user_id: userId },
  );
  if (error) throw error;
  return (data ?? []).map((row) => ({
    test_id: row.test_id,
    percentile: Number(row.percentile),
    sample_size: Number(row.sample_size),
  }));
}

/** Aggregate per-test percentiles into the 4-category cognitive profile. */
export function buildProfile(percentiles: TestPercentile[]): CognitiveProfile {
  const byTest = new Map(percentiles.map((p) => [p.test_id, p]));

  const categories: CategoryScore[] = CATEGORIES.map((category) => {
    const testsInCategory = Object.entries(TEST_CATEGORIES)
      .filter(([, cats]) => cats.includes(category))
      .map(([test_id]) => test_id);

    const played = testsInCategory
      .map((id) => byTest.get(id))
      .filter((p): p is TestPercentile => p != null);

    const avg =
      played.length > 0
        ? played.reduce((s, p) => s + p.percentile, 0) / played.length
        : null;

    return {
      category,
      percentile: avg,
      played: played.length,
      total: testsInCategory.length,
      tests: played,
    };
  });

  const withData = categories.filter((c) => c.percentile != null);
  const strongest =
    withData.length > 0
      ? withData.reduce((best, c) =>
          (c.percentile ?? 0) > (best.percentile ?? 0) ? c : best,
        ).category
      : null;

  return { categories, strongest };
}
