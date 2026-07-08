import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { fetchLeaderboard } from "@/lib/scores";
import { getScoreMeta } from "@/lib/score-metadata";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";

export function Leaderboard({ testId }: { testId: string }) {
  const { user } = useAuth();
  const meta = getScoreMeta(testId);
  const { data, isLoading } = useQuery({
    queryKey: ["leaderboard", testId, user?.id ?? null],
    queryFn: () => fetchLeaderboard(testId, 10, user?.id ?? null),
    staleTime: 30_000,
  });

  if (!meta) return null;

  const top = data?.top ?? [];
  const me = data?.me ?? null;

  return (
    <div className="mt-8 w-full max-w-md rounded-2xl border border-border bg-surface/60 p-6 text-left">
      <div className="mb-3 flex items-center gap-2">
        <Trophy className="h-3.5 w-3.5 text-primary" strokeWidth={2.5} />
        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          Top 10 · all time
        </h3>
      </div>
      {isLoading ? (
        <ol className="space-y-1" aria-hidden>
          {Array.from({ length: 6 }).map((_, i) => (
            <li
              key={i}
              className="flex items-center justify-between rounded-md px-2 py-1.5"
            >
              <span className="flex items-center gap-3">
                <span className="h-3 w-4 animate-pulse rounded bg-muted/60" />
                <span
                  className="h-3 animate-pulse rounded bg-muted/60"
                  style={{ width: `${60 + ((i * 17) % 40)}px` }}
                />
              </span>
              <span className="h-3 w-12 animate-pulse rounded bg-muted/60" />
            </li>
          ))}
        </ol>
      ) : top.length === 0 ? (
        <p className="py-3 text-center text-sm text-muted-foreground">
          No scores yet. Be the first.
        </p>
      ) : (
        <>
          <ol className="space-y-1">
            {top.map((row, i) => {
              const mine = user?.id && row.user_id === user.id;
              return (
                <li
                  key={row.id}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2 py-1.5 text-sm tabular-nums",
                    mine && "bg-primary/10 text-primary",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span className="w-5 font-mono text-xs text-muted-foreground">
                      {i + 1}
                    </span>
                    <span className="max-w-[10rem] truncate">
                      {row.username || (row.user_id ? "Anon" : "Guest")}
                      {mine ? " (you)" : ""}
                    </span>
                  </span>
                  <span className="font-mono">
                    {meta.format(row.score, { n_level: row.n_level })}
                  </span>
                </li>
              );
            })}
          </ol>
          {me && (
            <div className="mt-3 flex items-center justify-between rounded-md border-t border-border/60 px-2 pt-3 text-sm tabular-nums text-primary">
              <span className="flex items-center gap-3">
                <span className="w-auto font-mono text-xs text-muted-foreground">
                  #{me.rank}
                </span>
                <span>You</span>
              </span>
              <span className="font-mono">{meta.format(me.score)}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
