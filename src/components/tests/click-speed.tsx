import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";
import { MousePointerClick } from "lucide-react";

const DURATION_MS = 5000;

interface Attempt {
  clicks: number;
  cps: number;
}

export function ClickSpeedTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [clicks, setClicks] = useState(0);
  const [remainingMs, setRemainingMs] = useState(DURATION_MS);
  const [last, setLast] = useState<Attempt | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);

  const startedAtRef = useRef<number | null>(null);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const clicksRef = useRef(0);

  const clearTimers = () => {
    if (endTimerRef.current) {
      clearTimeout(endTimerRef.current);
      endTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const finish = useCallback(() => {
    clearTimers();
    const total = clicksRef.current;
    const cps = Math.round((total / (DURATION_MS / 1000)) * 10) / 10;
    const attempt: Attempt = { clicks: total, cps };
    setLast(attempt);
    setHistory((h) => [attempt, ...h].slice(0, 5));
    setRemainingMs(0);
    setState("results");
  }, []);

  const tick = useCallback(() => {
    if (startedAtRef.current == null) return;
    const elapsed = performance.now() - startedAtRef.current;
    const remaining = Math.max(0, DURATION_MS - elapsed);
    setRemainingMs(remaining);
    if (remaining > 0) {
      rafRef.current = requestAnimationFrame(tick);
    }
  }, []);

  const beginRound = useCallback(() => {
    clearTimers();
    clicksRef.current = 0;
    startedAtRef.current = null;
    setClicks(0);
    setRemainingMs(DURATION_MS);
  }, []);

  const start = () => {
    beginRound();
    setState("active");
  };

  const retry = () => {
    beginRound();
    setState("active");
  };

  const handleClick = () => {
    // First click starts the timer.
    if (startedAtRef.current == null) {
      startedAtRef.current = performance.now();
      endTimerRef.current = setTimeout(finish, DURATION_MS);
      rafRef.current = requestAnimationFrame(tick);
    }
    clicksRef.current += 1;
    setClicks(clicksRef.current);
  };

  const share = () => {
    if (!last) return;
    void shareScore({
      testId: "click-speed",
      scoreText: `${last.cps.toFixed(1)} CPS (${last.clicks} clicks)`,
    });
  };

  const isPersonalBest =
    last != null &&
    history.length > 1 &&
    last.cps === Math.max(...history.map((a) => a.cps));

  const started = startedAtRef.current != null;
  const secondsLeft = Math.ceil(remainingMs / 1000);

  return (
    <TestShell
      testName="Click Speed"
      testId="click-speed"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Click as fast as you can for 5 seconds."
      instructions={
        <div className="space-y-3">
          <p>
            When you're ready, click the circle. The timer starts on your{" "}
            <span className="text-foreground">first click</span> and runs for
            exactly 5 seconds.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Score = clicks per second (higher is better).
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <ClickPanel
          clicks={clicks}
          secondsLeft={secondsLeft}
          started={started}
          onClick={handleClick}
        />
      }
      scoreLabel="Clicks per second"
      scoreValue={last ? last.cps.toFixed(1) : "—"}
      numericScore={last?.cps ?? null}
      scoreUnit="CPS"
      scoreDetail={<ResultsDetail history={history} last={last} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function ClickPanel({
  clicks,
  secondsLeft,
  started,
  onClick,
}: {
  clicks: number;
  secondsLeft: number;
  started: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-10 px-6 text-center">
      <div className="flex items-center gap-10">
        <Stat label="Time" value={started ? `${secondsLeft}s` : "5s"} />
        <Stat label="Clicks" value={clicks} highlight />
      </div>
      <button
        type="button"
        onClick={onClick}
        aria-label="Click as fast as you can"
        className={cn(
          "flex h-64 w-64 select-none flex-col items-center justify-center rounded-full text-primary-foreground",
          "bg-primary shadow-[0_0_60px_-10px_hsl(var(--primary)/0.6)] transition-transform duration-75",
          "active:scale-95 hover:brightness-110",
          "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/40",
        )}
      >
        <MousePointerClick className="h-14 w-14 opacity-90" strokeWidth={1.75} />
        <p className="mt-3 font-display text-3xl font-bold tracking-tight">
          {started ? "GO!" : "Click!"}
        </p>
      </button>
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        {started ? "Keep going…" : "First click starts the timer"}
      </p>
    </div>
  );
}

function Stat({
  label,
  value,
  highlight,
}: {
  label: string;
  value: number | string;
  highlight?: boolean;
}) {
  return (
    <div className="flex flex-col items-center">
      <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "font-display text-5xl font-bold tabular-nums tracking-tight md:text-6xl",
          highlight ? "text-primary" : "text-foreground",
        )}
      >
        {value}
      </span>
    </div>
  );
}

function ResultsDetail({
  history,
  last,
}: {
  history: Attempt[];
  last: Attempt | null;
}) {
  return (
    <div className="mt-2 space-y-4">
      {last && (
        <p className="tabular-nums">
          {last.clicks} clicks in 5s
        </p>
      )}
      {history.length > 0 && (
        <div className="flex items-center justify-center gap-1.5">
          {history.map((a, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              {a.cps.toFixed(1)} CPS
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
