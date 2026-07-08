import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  bestOf,
  downloadBlob,
  fileStamp,
  runsToCsv,
  runsToJson,
  type RunRecord,
} from "@/lib/test-analytics";

/**
 * Universal per-test analysis block: recent runs on this device + export.
 * Rendered by TestShell for every test that produces a numeric score.
 *
 * Per-test breakdown UIs (e.g. Aim Trainer's distance bands, reaction
 * timeline) still live inside each test's own `scoreDetail`.
 */
export function ResultsAnalysis({
  testId,
  runs,
}: {
  testId: string;
  runs: RunRecord[];
}) {
  const best = useMemo(() => bestOf(runs), [runs]);

  if (runs.length === 0) return null;

  const exportJson = () => {
    downloadBlob(
      `${testId}-${fileStamp()}.json`,
      runsToJson(testId, runs),
      "application/json",
    );
  };
  const exportCsv = () => {
    downloadBlob(
      `${testId}-${fileStamp()}.csv`,
      runsToCsv(testId, runs),
      "text/csv",
    );
  };

  return (
    <div className="mt-8 w-full max-w-md space-y-3">
      <div className="rounded-xl border border-border bg-surface/60 p-3">
        <div className="mb-2 flex items-baseline justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
            Recent runs
          </span>
          <span className="text-[10px] text-muted-foreground">
            last {runs.length} · saved on this device
          </span>
        </div>
        <ol className="divide-y divide-border/60">
          {runs.map((r, i) => {
            const isBest = best != null && r.score === best;
            return (
              <li
                key={`${r.at}-${i}`}
                className="grid grid-cols-[auto_1fr_auto] items-center gap-3 py-1.5 text-[11px] tabular-nums"
              >
                <span className="w-4 text-right text-muted-foreground/70">
                  {i + 1}
                </span>
                <span className="truncate text-muted-foreground">
                  {formatWhen(r.at)}
                </span>
                <span
                  className={cn(
                    "font-mono",
                    isBest ? "text-primary" : "text-foreground",
                  )}
                  title={isBest ? "Best on this device" : undefined}
                >
                  {r.formatted ?? `${r.score}${r.unit ? ` ${r.unit}` : ""}`}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex items-center justify-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Export
        </span>
        <button
          type="button"
          onClick={exportJson}
          className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
        >
          JSON
        </button>
        <button
          type="button"
          onClick={exportCsv}
          className="rounded-md border border-border bg-surface px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
        >
          CSV
        </button>
      </div>
    </div>
  );
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (sameDay) return time;
  const date = d.toLocaleDateString([], { month: "short", day: "numeric" });
  return `${date} · ${time}`;
}
