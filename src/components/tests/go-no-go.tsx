import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";

const TOTAL_ROUNDS = 20;
const GO_PROBABILITY = 0.8;
const STIMULUS_MS = 700;
const MIN_ISI_MS = 1000;
const MAX_ISI_MS = 2000;

type Kind = "go" | "no-go";

interface Result {
  accuracy: number;
  avgMs: number | null;
  hits: number;
  misses: number;
  falseAlarms: number;
}

export function GoNoGoTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [phase, setPhase] = useState<"idle" | "stimulus">("idle");
  const [kind, setKind] = useState<Kind>("go");
  const [roundIndex, setRoundIndex] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [falseAlarms, setFalseAlarms] = useState(0);
  const [rtSum, setRtSum] = useState(0);
  const [feedback, setFeedback] = useState<"hit" | "miss" | "fa" | null>(null);
  const [last, setLast] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);

  const stimulusStartRef = useRef<number>(0);
  const stimulusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const answeredRef = useRef(false);

  // Live counters kept in refs so timeouts always see the latest values
  // without re-scheduling on every state change.
  const roundIndexRef = useRef(0);
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const falseAlarmsRef = useRef(0);
  const rtSumRef = useRef(0);

  const clearTimers = () => {
    if (stimulusTimerRef.current) clearTimeout(stimulusTimerRef.current);
    if (isiTimerRef.current) clearTimeout(isiTimerRef.current);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    stimulusTimerRef.current = null;
    isiTimerRef.current = null;
    feedbackTimerRef.current = null;
  };

  useEffect(() => () => clearTimers(), []);

  const finish = useCallback(() => {
    clearTimers();
    const h = hitsRef.current;
    const m = missesRef.current;
    const fa = falseAlarmsRef.current;
    const rawAccuracy = Math.round(((h - fa) / TOTAL_ROUNDS) * 100);
    const accuracy = Math.max(0, rawAccuracy);
    const avgMs = h > 0 ? Math.round(rtSumRef.current / h) : null;
    const result: Result = {
      accuracy,
      avgMs,
      hits: h,
      misses: m,
      falseAlarms: fa,
    };
    setLast(result);
    setHistory((history) => [result, ...history].slice(0, 5));
    setState("results");
  }, []);

  const scheduleNext = useCallback(() => {
    if (roundIndexRef.current >= TOTAL_ROUNDS) {
      finish();
      return;
    }
    setPhase("idle");
    const delay = MIN_ISI_MS + Math.random() * (MAX_ISI_MS - MIN_ISI_MS);
    isiTimerRef.current = setTimeout(() => {
      const nextKind: Kind = Math.random() < GO_PROBABILITY ? "go" : "no-go";
      setKind(nextKind);
      setPhase("stimulus");
      answeredRef.current = false;
      stimulusStartRef.current = performance.now();

      stimulusTimerRef.current = setTimeout(() => {
        // Stimulus timed out with no click.
        if (answeredRef.current) return;
        answeredRef.current = true;
        roundIndexRef.current += 1;
        setRoundIndex(roundIndexRef.current);
        if (nextKind === "go") {
          missesRef.current += 1;
          setMisses(missesRef.current);
          setFeedback("miss");
        }
        // no-go with no click = correct rejection (no feedback flash needed)
        feedbackTimerRef.current = setTimeout(() => {
          setFeedback(null);
          scheduleNext();
        }, 200);
      }, STIMULUS_MS);
    }, delay);
  }, [finish]);

  const beginTest = useCallback(() => {
    clearTimers();
    roundIndexRef.current = 0;
    hitsRef.current = 0;
    missesRef.current = 0;
    falseAlarmsRef.current = 0;
    rtSumRef.current = 0;
    setRoundIndex(0);
    setHits(0);
    setMisses(0);
    setFalseAlarms(0);
    setRtSum(0);
    setFeedback(null);
    setPhase("idle");
    scheduleNext();
  }, [scheduleNext]);

  const start = () => {
    setState("active");
    beginTest();
  };

  const retry = () => {
    setState("active");
    beginTest();
  };

  const handleClick = () => {
    if (phase !== "stimulus" || answeredRef.current) return;
    answeredRef.current = true;
    if (stimulusTimerRef.current) {
      clearTimeout(stimulusTimerRef.current);
      stimulusTimerRef.current = null;
    }

    const rt = performance.now() - stimulusStartRef.current;
    roundIndexRef.current += 1;
    setRoundIndex(roundIndexRef.current);

    if (kind === "go") {
      hitsRef.current += 1;
      rtSumRef.current += rt;
      setHits(hitsRef.current);
      setRtSum(rtSumRef.current);
      setFeedback("hit");
    } else {
      falseAlarmsRef.current += 1;
      setFalseAlarms(falseAlarmsRef.current);
      setFeedback("fa");
    }

    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
      scheduleNext();
    }, 200);
  };

  const share = () => {
    if (!last) return;
    void shareScore({
      testId: "go-no-go",
      scoreText: `${last.accuracy}% accuracy${
        last.avgMs != null ? ` · ${last.avgMs}ms avg` : ""
      }`,
    });
  };

  const isPersonalBest =
    last != null &&
    history.length > 1 &&
    last.accuracy === Math.max(...history.map((h) => h.accuracy));

  return (
    <TestShell
      testName="Go/No-Go"
      testId="go-no-go"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Click green. Ignore red."
      instructions={
        <div className="space-y-3">
          <p>
            Click when you see a{" "}
            <span className="text-primary">GREEN</span> circle. Do{" "}
            <span className="text-destructive">NOT</span> click on{" "}
            <span className="text-destructive">RED</span> circles.
          </p>
          <p className="text-xs uppercase tracking-widest">
            20 rounds. Each circle stays visible for 700ms.
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <GoNoGoPanel
          phase={phase}
          kind={kind}
          feedback={feedback}
          roundIndex={roundIndex}
          hits={hits}
          falseAlarms={falseAlarms}
          onClick={handleClick}
        />
      }
      scoreLabel="Accuracy"
      scoreValue={last ? last.accuracy : "—"}
      numericScore={last?.accuracy ?? null}
      scoreUnit="%"
      scoreDetail={<ResultsDetail history={history} last={last} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function GoNoGoPanel({
  phase,
  kind,
  feedback,
  roundIndex,
  hits,
  falseAlarms,
  onClick,
}: {
  phase: "idle" | "stimulus";
  kind: Kind;
  feedback: "hit" | "miss" | "fa" | null;
  roundIndex: number;
  hits: number;
  falseAlarms: number;
  onClick: () => void;
}) {
  const showCircle = phase === "stimulus";
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-full w-full flex-col items-center justify-center gap-14 px-6 text-center focus-visible:outline-none"
      aria-label="Go/No-Go test area"
    >
      <div className="flex items-center gap-10 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <span>
          Round{" "}
          <span className="text-foreground tabular-nums">
            {Math.min(roundIndex + (showCircle ? 1 : 0), TOTAL_ROUNDS)}/
            {TOTAL_ROUNDS}
          </span>
        </span>
        <span>
          Hits <span className="text-foreground tabular-nums">{hits}</span>
        </span>
        <span>
          False{" "}
          <span className="text-destructive tabular-nums">{falseAlarms}</span>
        </span>
      </div>

      <div className="flex h-64 w-64 items-center justify-center">
        {showCircle ? (
          <div
            className={cn(
              "h-48 w-48 rounded-full transition-transform duration-75",
              kind === "go"
                ? "bg-primary shadow-[0_0_60px_-10px_hsl(var(--primary)/0.6)]"
                : "bg-destructive shadow-[0_0_60px_-10px_hsl(var(--destructive)/0.6)]",
              feedback === "hit" && "scale-105",
              feedback === "fa" && "scale-95 opacity-60",
            )}
          />
        ) : (
          <div className="h-2 w-2 rounded-full bg-muted-foreground/40" />
        )}
      </div>

      <p
        className={cn(
          "text-sm uppercase tracking-[0.2em]",
          feedback === "hit" && "text-primary",
          feedback === "miss" && "text-destructive",
          feedback === "fa" && "text-destructive",
          !feedback && "text-muted-foreground",
        )}
      >
        {feedback === "hit"
          ? "Hit"
          : feedback === "miss"
            ? "Missed a green"
            : feedback === "fa"
              ? "Don't click red"
              : "Click anywhere"}
      </p>
    </button>
  );
}

function ResultsDetail({
  history,
  last,
}: {
  history: Result[];
  last: Result | null;
}) {
  return (
    <div className="mt-2 space-y-4">
      {last && (
        <p className="tabular-nums">
          Avg reaction:{" "}
          <span className="text-foreground">
            {last.avgMs != null ? `${last.avgMs}ms` : "—"}
          </span>{" "}
          · {last.hits} hits · {last.misses} missed · {last.falseAlarms} false
        </p>
      )}
      {history.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {history.map((h, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              {h.accuracy}%
              {h.avgMs != null && ` · ${h.avgMs}ms`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
