import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Flame, Sparkles, ArrowRight, Check } from "lucide-react";
import {
  getDailyTest,
  getDateKey,
  hasCompletedToday,
  computeDailyStreak,
} from "@/lib/daily-challenge";
import { fetchUserScores } from "@/lib/scores";
import { useAuth } from "@/hooks/use-auth";

/**
 * Featured "today's challenge" banner. The test is deterministic per UTC day
 * so every player sees the same one. Signed-in users get streak + completion
 * state; signed-out users just see the featured test and can play it.
 */
export function DailyChallengeBanner() {
  const { user } = useAuth();
  const today = getDailyTest();
  const dateKey = getDateKey();
  const Icon = today.icon;

  const { data: userScores } = useQuery({
    queryKey: ["user-scores", user?.id ?? null],
    queryFn: () => (user?.id ? fetchUserScores(user.id) : Promise.resolve([])),
    enabled: !!user?.id,
    staleTime: 30_000,
  });

  const done = userScores ? hasCompletedToday(userScores) : false;
  const streak = userScores ? computeDailyStreak(userScores) : 0;

  return (
    <section className="mt-16">
      <Link
        to="/tests/$testId"
        params={{ testId: today.id }}
        className="group relative flex flex-col gap-6 overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 via-surface to-surface p-6 transition-all hover:-translate-y-0.5 hover:border-primary/60 md:flex-row md:items-center md:justify-between md:p-8"
      >
        <div className="flex items-start gap-5">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground ring-1 ring-primary/40">
            <Icon className="h-6 w-6" strokeWidth={2} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">
                <Sparkles className="h-3 w-3" strokeWidth={2.5} />
                Daily challenge
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {dateKey} · UTC
              </span>
              {done && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-emerald-500">
                  <Check className="h-3 w-3" strokeWidth={3} /> Done
                </span>
              )}
            </div>
            <h2 className="mt-3 font-display text-2xl font-bold tracking-tight md:text-3xl">
              {today.name}
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
              {today.description} Everyone plays the same test today — come back
              tomorrow for a new one.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 md:flex-col md:items-end md:gap-3">
          {user && (
            <div
              className={
                streak > 0
                  ? "flex items-center gap-2 rounded-full border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-sm font-semibold text-orange-500"
                  : "flex items-center gap-2 rounded-full border border-border bg-surface-elevated px-3 py-1.5 text-sm font-semibold text-muted-foreground"
              }
              title="Consecutive days you've completed the Daily Challenge. Miss a day and it resets to 0."
            >
              <Flame className="h-4 w-4" strokeWidth={2.5} />
              <span className="tabular-nums">{streak}</span>
              <span className="text-xs font-medium uppercase tracking-widest opacity-80">
                day{streak === 1 ? "" : "s"} streak
              </span>
            </div>
          )}
          <span className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-transform group-hover:translate-x-0.5">
            {done ? "Play again" : "Play now"}
            <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
          </span>
        </div>
      </Link>
    </section>
  );
}
