import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight, Zap } from "lucide-react";
import { TESTS } from "@/lib/tests";
import { fetchLeaderboard } from "@/lib/scores";
import { getScoreMeta } from "@/lib/score-metadata";
import { DailyChallengeBanner } from "@/components/daily-challenge-banner";
import ogImage from "@/assets/og-image.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:image", content: ogImage },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:url", content: "/" },
      { name: "twitter:image", content: ogImage },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: Home,
});

function Home() {
  // Fetch the current #1 score per test so cards demonstrate real activity.
  const bestQueries = useQueries({
    queries: TESTS.map((test) => ({
      queryKey: ["leaderboard", test.id, null] as const,
      queryFn: () => fetchLeaderboard(test.id, 1, null),
      staleTime: 60_000,
    })),
  });
  const bestByTest = new Map<string, number>();
  TESTS.forEach((test, i) => {
    const top = bestQueries[i]?.data?.top?.[0];
    if (top) bestByTest.set(test.id, top.score);
  });

  return (
    <div className="mx-auto max-w-6xl px-6 pb-24 pt-20 md:pt-28">
      {/* Hero */}
      <section className="max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-surface px-3 py-1 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          <Zap className="h-3 w-3 text-primary" strokeWidth={2.5} />
          No sign-up. Play instantly.
        </span>
        <h1 className="mt-6 font-display text-5xl font-bold leading-[0.95] tracking-tight md:text-7xl">
          Measure your mind.
          <br />
          <span className="text-muted-foreground">Beat it tomorrow.</span>
        </h1>
        <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
          Eight short tests for reaction, memory, and speed. Under two minutes
          each. Your score appears the second you finish.
        </p>
      </section>
      <DailyChallengeBanner />

      {/* Test grid */}
      <section className="mt-20">
        <div className="mb-6 flex items-end justify-between border-b border-border/60 pb-4">
          <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            Choose a test
          </h2>
          <span className="text-xs tabular-nums text-muted-foreground">
            {String(TESTS.length).padStart(2, "0")} available
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TESTS.map((test) => {
            const Icon = test.icon;
            const bestScore = bestByTest.get(test.id);
            const meta = getScoreMeta(test.id);
            const bestLabel =
              bestScore != null && meta ? meta.format(bestScore) : null;
            return (
              <Link
                key={test.id}
                to="/tests/$testId"
                params={{ testId: test.id }}
                className="group relative flex flex-col rounded-xl border border-border bg-surface p-5 transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20 transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                    <Icon className="h-5 w-5" strokeWidth={2} />
                  </div>
                  {bestLabel ? (
                    <span
                      className="font-mono text-[11px] tabular-nums text-muted-foreground"
                      title="Current #1 on the leaderboard"
                    >
                      Best · <span className="text-foreground">{bestLabel}</span>
                    </span>
                  ) : (
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      LIVE
                    </span>
                  )}
                </div>
                <h3 className="mt-6 font-display text-base font-semibold tracking-tight">
                  {test.name}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {test.description}
                </p>
                <ArrowRight className="absolute bottom-5 right-5 h-4 w-4 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:text-primary group-hover:opacity-100" />
              </Link>
            );
          })}
        </div>
      </section>


      {/* Principles strip */}
      <section className="mt-24 grid grid-cols-1 gap-8 border-t border-border/60 pt-10 md:grid-cols-3">
        {[
          {
            k: "01",
            t: "Zero friction",
            d: "Every test is playable in one click. Sign in only to save scores.",
          },
          {
            k: "02",
            t: "Instant feedback",
            d: "Results appear the moment a test ends. No reloads, no waiting.",
          },
          {
            k: "03",
            t: "One thing at a time",
            d: "During a test, everything else disappears. Just you and the score.",
          },
        ].map((p) => (
          <div key={p.k}>
            <p className="font-mono text-xs tabular-nums text-primary">{p.k}</p>
            <h3 className="mt-3 font-display text-lg font-semibold">{p.t}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {p.d}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
