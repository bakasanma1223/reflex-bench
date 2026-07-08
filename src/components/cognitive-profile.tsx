import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from "recharts";
import { Sparkles, Lock } from "lucide-react";
import {
  buildProfile,
  CATEGORIES,
  CATEGORY_BLURB,
  fetchUserPercentiles,
  type Category,
} from "@/lib/cognitive-profile";
import { cn } from "@/lib/utils";

interface Props {
  userId: string;
}

/**
 * Cognitive Profile — a single shareable "cognitive fingerprint" across the
 * four categories, built from percentile ranks (not raw scores) so it stays
 * comparable across tests with wildly different units.
 */
export function CognitiveProfile({ userId }: Props) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["cognitive-profile", userId],
    queryFn: () => fetchUserPercentiles(userId),
    staleTime: 30_000,
  });

  const profile = useMemo(() => buildProfile(data ?? []), [data]);

  const chartData = useMemo(
    () =>
      profile.categories.map((c) => ({
        category: c.category,
        // Recharts renders 0 as center — use 0 (not null) for gray-out categories
        // so the polygon still closes cleanly.
        value: c.percentile != null ? Math.round(c.percentile * 100) : 0,
        played: c.played > 0,
      })),
    [profile],
  );

  const anyData = profile.categories.some((c) => c.percentile != null);
  const strongest = profile.strongest;

  return (
    <section className="rounded-2xl border border-border bg-surface p-6 md:p-8">
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" strokeWidth={2.5} />
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Cognitive profile
        </h2>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Your percentile rank across every test you've played, grouped into four
        cognitive categories.
      </p>

      {isLoading ? (
        <div className="mt-8 h-72 animate-pulse rounded-xl bg-muted/40" />
      ) : error ? (
        <p className="mt-8 text-sm text-destructive">
          Couldn't load your profile. Try again in a moment.
        </p>
      ) : !anyData ? (
        <div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          Play a test to unlock your cognitive profile.
        </div>
      ) : (
        <div className="mt-6 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={chartData} outerRadius="75%">
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis
                  dataKey="category"
                  tick={{
                    fill: "hsl(var(--foreground))",
                    fontSize: 12,
                    fontWeight: 500,
                  }}
                />
                <PolarRadiusAxis
                  domain={[0, 100]}
                  tick={false}
                  axisLine={false}
                />
                <Radar
                  name="Percentile"
                  dataKey="value"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  fill="hsl(var(--primary))"
                  fillOpacity={0.25}
                  isAnimationActive={false}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-4">
            {strongest && (
              <p className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
                <span className="text-muted-foreground">
                  Your strongest edge:{" "}
                </span>
                <span className="font-semibold text-primary">{strongest}.</span>
              </p>
            )}
            <ul className="space-y-2">
              {profile.categories.map((c) => (
                <CategoryRow key={c.category} category={c.category} score={c} />
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}

function CategoryRow({
  category,
  score,
}: {
  category: Category;
  score: ReturnType<typeof buildProfile>["categories"][number];
}) {
  const unlocked = score.percentile != null;
  const pct = unlocked ? Math.round((score.percentile ?? 0) * 100) : 0;

  return (
    <li
      className={cn(
        "flex items-center gap-4 rounded-lg border px-4 py-2.5 text-sm",
        unlocked
          ? "border-border bg-surface-elevated"
          : "border-dashed border-border/60 bg-transparent text-muted-foreground",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">{category}</span>
          {!unlocked && (
            <Lock className="h-3 w-3 text-muted-foreground" strokeWidth={2} />
          )}
        </div>
        <span className="truncate text-xs text-muted-foreground">
          {unlocked
            ? `Faster/better than ${pct}% of players · ${score.played}/${score.total} tests played`
            : `Play a ${category} test to unlock this`}
        </span>
      </div>
      <div className="shrink-0 text-right">
        {unlocked ? (
          <span className="font-display text-2xl font-bold tabular-nums text-foreground">
            {pct}
            <span className="ml-0.5 text-xs font-medium text-muted-foreground">
              %
            </span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </div>
    </li>
  );
}

// Keep the blurb map used somewhere so downstream tooling can reference it.
export const _blurbs = CATEGORY_BLURB;
export const _categories = CATEGORIES;
