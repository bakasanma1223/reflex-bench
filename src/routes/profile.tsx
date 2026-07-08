import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, LogIn, Trophy } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { fetchUserScores, type ScoreRow } from "@/lib/scores";
import { getScoreMeta } from "@/lib/score-metadata";
import { TESTS } from "@/lib/tests";
import { CognitiveProfile } from "@/components/cognitive-profile";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Your profile — ReflexBench" },
      {
        name: "description",
        content: "Your personal bests and score history across ReflexBench tests.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const { user, isAuthenticated, loading, openAuth } = useAuth();

  const { data: scores, isLoading } = useQuery({
    queryKey: ["user-scores", user?.id],
    queryFn: () => fetchUserScores(user!.id),
    enabled: !!user,
    staleTime: 15_000,
  });

  const bests = useMemo(() => computePersonalBests(scores ?? []), [scores]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-24 text-center text-muted-foreground">
        Loading…
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-lg px-6 py-24 text-center">
        <LogIn className="mx-auto h-8 w-8 text-muted-foreground" />
        <h1 className="mt-6 font-display text-3xl font-bold tracking-tight">
          Sign in to see your profile
        </h1>
        <p className="mt-3 text-muted-foreground">
          Track your personal bests and score history across every test.
        </p>
        <Button size="lg" className="mt-8" onClick={openAuth}>
          Sign in
        </Button>
      </div>
    );
  }

  const displayName =
    (user?.user_metadata?.username as string | undefined) ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "You";

  return (
    <div className="mx-auto max-w-4xl px-6 py-16">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All tests
      </Link>

      <div className="mt-10 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-2xl font-bold uppercase text-primary-foreground">
          {displayName.charAt(0)}
        </div>
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {displayName}
          </h1>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
        </div>
      </div>

      <section className="mt-14">
        <CognitiveProfile userId={user!.id} />
      </section>

      <section className="mt-14">
        <div className="mb-4 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-primary" strokeWidth={2.5} />
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Personal bests
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TESTS.map((test) => {
            const Icon = test.icon;
            const meta = getScoreMeta(test.id);
            const best = bests.get(test.id);
            return (
              <Link
                key={test.id}
                to="/tests/$testId"
                params={{ testId: test.id }}
                className="group flex flex-col rounded-xl border border-border bg-surface p-5 transition-colors hover:border-primary/50 hover:bg-surface-elevated"
              >
                <div className="flex items-center gap-2 text-muted-foreground group-hover:text-primary">
                  <Icon className="h-4 w-4" strokeWidth={2} />
                  <span className="text-xs font-medium uppercase tracking-widest">
                    {test.name}
                  </span>
                </div>
                <div className="mt-4 font-display text-2xl font-bold tabular-nums">
                  {best != null && meta ? (
                    meta.format(best)
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="mt-14">
        <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Score history
        </h2>
        {isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Loading…
          </p>
        ) : !scores || scores.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No scores yet — play a test to see it here.
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {scores.map((row) => {
              const test = TESTS.find((t) => t.id === row.test_id);
              const meta = getScoreMeta(row.test_id);
              const best = bests.get(row.test_id);
              const isBest = best != null && Number(row.score) === best;
              return (
                <li
                  key={row.id}
                  className="flex items-center justify-between px-5 py-3 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-medium">
                      {test?.name ?? row.test_id}
                    </span>
                    {isBest && (
                      <span className="rounded-full border border-record/40 bg-record/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-record">
                        Best
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className={cn("font-mono", isBest && "text-record")}>
                      {meta
                        ? meta.format(Number(row.score))
                        : `${row.score} ${row.metric_unit}`}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDate(row.created_at)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

function computePersonalBests(rows: ScoreRow[]) {
  const bests = new Map<string, number>();
  for (const row of rows) {
    const meta = getScoreMeta(row.test_id);
    if (!meta) continue;
    const score = Number(row.score);
    const current = bests.get(row.test_id);
    if (
      current == null ||
      (meta.higherIsBetter ? score > current : score < current)
    ) {
      bests.set(row.test_id, score);
    }
  }
  return bests;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
