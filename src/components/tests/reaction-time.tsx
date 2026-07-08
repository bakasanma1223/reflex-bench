import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MousePointerClick } from "lucide-react";

type Phase = "waiting" | "ready" | "tooSoon";

const MIN_DELAY_MS = 2000;
const MAX_DELAY_MS = 5000;

export function ReactionTimeTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [phase, setPhase] = useState<Phase>("waiting");
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const beginRound = useCallback(() => {
    clearTimer();
    setPhase("waiting");
    startedAtRef.current = null;
    const delay =
      MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS);
    timerRef.current = setTimeout(() => {
      startedAtRef.current = performance.now();
      setPhase("ready");
    }, delay);
  }, []);

  // Cleanup on unmount
  useEffect(() => () => clearTimer(), []);

  const start = () => {
    setState("active");
    beginRound();
  };

  const retry = () => {
    setState("active");
    beginRound();
  };

  const handlePanelClick = () => {
    if (phase === "waiting") {
      clearTimer();
      setPhase("tooSoon");
      return;
    }
    if (phase === "ready" && startedAtRef.current != null) {
      const ms = Math.round(performance.now() - startedAtRef.current);
      setLastMs(ms);
      setHistory((h) => [ms, ...h].slice(0, 5));
      setState("results");
    }
  };

  const share = () => {
    if (lastMs == null) return;
    void shareScore({ testId: "reaction-time", scoreText: `${lastMs}ms` });
  };

  const avgLast5 =
    history.length > 0
      ? Math.round(history.reduce((s, n) => s + n, 0) / history.length)
      : null;

  const isPersonalBest =
    lastMs != null && history.length > 1 && lastMs === Math.min(...history);

  return (
    <TestShell
      testName="Reaction Time"
      testId="reaction-time"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Click when you see green."
      instructions={
        <div className="space-y-3">
          <p>
            When the panel turns from{" "}
            <span className="text-destructive">red</span> to{" "}
            <span className="text-primary">green</span>, click as fast as you
            can.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Click too early and the round restarts.
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <ReactionPanel phase={phase} onClick={handlePanelClick} onRetry={retry} />
      }
      scoreLabel="Reaction time"
      scoreValue={lastMs ?? "—"}
      numericScore={lastMs}
      scoreUnit="ms"
      scoreDetail={
        <ResultsDetail history={history} avg={avgLast5} lastMs={lastMs} />
      }
      isPersonalBest={isPersonalBest}
    />
  );
}

function ReactionPanel({
  phase,
  onClick,
  onRetry,
}: {
  phase: Phase;
  onClick: () => void;
  onRetry: () => void;
}) {
  if (phase === "tooSoon") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-destructive/15 px-6 text-center">
        <p className="font-display text-6xl font-bold tracking-tight text-destructive md:text-7xl">
          Too soon!
        </p>
        <p className="mt-4 max-w-md text-muted-foreground">
          You clicked before the panel turned green. Try again.
        </p>
        <Button size="lg" className="mt-10 h-12 px-8" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  const isReady = phase === "ready";
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex h-full w-full flex-col items-center justify-center text-center transition-colors duration-75",
        isReady
          ? "bg-primary text-primary-foreground"
          : "bg-destructive/80 text-primary-foreground",
      )}
    >
      <MousePointerClick
        className="h-14 w-14 opacity-80"
        strokeWidth={1.75}
      />
      <p className="mt-6 font-display text-4xl font-bold tracking-tight md:text-6xl">
        {isReady ? "Click!" : "Wait for green…"}
      </p>
      <p className="mt-3 text-sm uppercase tracking-[0.2em] opacity-70">
        {isReady ? "Now" : "Anywhere on this panel"}
      </p>
    </button>
  );
}

function ResultsDetail({
  history,
  avg,
  lastMs,
}: {
  history: number[];
  avg: number | null;
  lastMs: number | null;
}) {
  return (
    <div className="mt-2 space-y-4">
      {history.length > 1 && avg != null && (
        <p className="tabular-nums">
          Avg of last {history.length}:{" "}
          <span className="text-foreground">{avg}ms</span>
        </p>
      )}
      {history.length > 0 && (
        <div className="flex items-center justify-center gap-1.5">
          {history.map((ms, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                ms === lastMs && i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              {ms}ms
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
