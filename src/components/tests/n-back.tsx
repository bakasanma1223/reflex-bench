import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TOTAL_TRIALS = 20; // scored trials (in addition to the first N warmup trials)
const STIMULUS_MS = 800;
const ISI_MS = 1700; // 2.5s cycle total
const CYCLE_MS = STIMULUS_MS + ISI_MS;
const MATCH_PROBABILITY = 0.35;
const STARTING_N = 2;
const PROMOTION_THRESHOLD = 80; // % accuracy to unlock next N

interface Result {
  accuracy: number;
  nLevel: number;
  hits: number;
  misses: number;
  falseAlarms: number;
  correctRejections: number;
}

export function NBackTest() {
  // Session-local N — bumps up after any run at or above the threshold.
  const [nLevel, setNLevel] = useState<number>(STARTING_N);

  const [state, setState] = useState<TestState>("instructions");
  const [activeCell, setActiveCell] = useState<number | null>(null);
  const [showStim, setShowStim] = useState(false);
  const [trialIndex, setTrialIndex] = useState(0); // 0-based, includes warmups
  const [feedback, setFeedback] = useState<"hit" | "miss" | "fa" | "cr" | null>(
    null,
  );
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [falseAlarms, setFalseAlarms] = useState(0);
  const [correctRejections, setCorrectRejections] = useState(0);
  const [last, setLast] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const [promoted, setPromoted] = useState(false);

  const sequenceRef = useRef<number[]>([]);
  const trialIndexRef = useRef(0);
  const respondedRef = useRef(false);
  const hitsRef = useRef(0);
  const missesRef = useRef(0);
  const falseAlarmsRef = useRef(0);
  const correctRejectionsRef = useRef(0);
  const nLevelRef = useRef(STARTING_N);

  const stimulusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cycleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (stimulusTimerRef.current) clearTimeout(stimulusTimerRef.current);
    if (cycleTimerRef.current) clearTimeout(cycleTimerRef.current);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    stimulusTimerRef.current = null;
    cycleTimerRef.current = null;
    feedbackTimerRef.current = null;
  };

  useEffect(() => () => clearTimers(), []);

  const buildSequence = (n: number): number[] => {
    // Warmup: first `n` random positions (no possible match).
    // Then TOTAL_TRIALS scored trials with MATCH_PROBABILITY of matching pos[i-n].
    const seq: number[] = [];
    for (let i = 0; i < n; i++) seq.push(Math.floor(Math.random() * 9));
    for (let i = 0; i < TOTAL_TRIALS; i++) {
      const target = seq[seq.length - n];
      if (Math.random() < MATCH_PROBABILITY) {
        seq.push(target);
      } else {
        let pick = Math.floor(Math.random() * 9);
        // ensure non-match
        if (pick === target) pick = (pick + 1 + Math.floor(Math.random() * 8)) % 9;
        seq.push(pick);
      }
    }
    return seq;
  };

  const finish = useCallback(() => {
    clearTimers();
    const h = hitsRef.current;
    const m = missesRef.current;
    const fa = falseAlarmsRef.current;
    const cr = correctRejectionsRef.current;
    const rawAccuracy = Math.round(((h + cr - fa) / TOTAL_TRIALS) * 100);
    const accuracy = Math.max(0, Math.min(100, rawAccuracy));
    const result: Result = {
      accuracy,
      nLevel: nLevelRef.current,
      hits: h,
      misses: m,
      falseAlarms: fa,
      correctRejections: cr,
    };
    setLast(result);
    setHistory((history) => [result, ...history].slice(0, 5));
    if (accuracy >= PROMOTION_THRESHOLD) {
      setPromoted(true);
      setNLevel((n) => n + 1);
    } else {
      setPromoted(false);
    }
    setState("results");
  }, []);

  const scoreCurrentTrial = useCallback(() => {
    // Called at the end of each stimulus window if the user did NOT click.
    const n = nLevelRef.current;
    const i = trialIndexRef.current;
    if (i < n) {
      // warmup — no scoring, no feedback
      return;
    }
    const seq = sequenceRef.current;
    const isMatch = seq[i] === seq[i - n];
    if (isMatch) {
      missesRef.current += 1;
      setMisses(missesRef.current);
      setFeedback("miss");
    } else {
      correctRejectionsRef.current += 1;
      setCorrectRejections(correctRejectionsRef.current);
      setFeedback("cr");
    }
  }, []);

  const startTrial = useCallback(() => {
    const seq = sequenceRef.current;
    const i = trialIndexRef.current;
    if (i >= seq.length) {
      finish();
      return;
    }
    respondedRef.current = false;
    setActiveCell(seq[i]);
    setShowStim(true);
    setFeedback(null);

    // Hide stimulus after STIMULUS_MS; if no response, auto-score.
    stimulusTimerRef.current = setTimeout(() => {
      setShowStim(false);
      if (!respondedRef.current) {
        respondedRef.current = true;
        scoreCurrentTrial();
      }
    }, STIMULUS_MS);

    // Advance to next trial after the full cycle.
    cycleTimerRef.current = setTimeout(() => {
      setFeedback(null);
      trialIndexRef.current += 1;
      setTrialIndex(trialIndexRef.current);
      startTrial();
    }, CYCLE_MS);
  }, [finish, scoreCurrentTrial]);

  const beginTest = useCallback(() => {
    clearTimers();
    nLevelRef.current = nLevel;
    sequenceRef.current = buildSequence(nLevel);
    trialIndexRef.current = 0;
    hitsRef.current = 0;
    missesRef.current = 0;
    falseAlarmsRef.current = 0;
    correctRejectionsRef.current = 0;
    setTrialIndex(0);
    setHits(0);
    setMisses(0);
    setFalseAlarms(0);
    setCorrectRejections(0);
    setFeedback(null);
    setPromoted(false);
    startTrial();
  }, [nLevel, startTrial]);

  const start = () => {
    setState("active");
    beginTest();
  };

  const retry = () => {
    setState("active");
    beginTest();
  };

  const handleMatchClick = () => {
    if (respondedRef.current) return;
    const n = nLevelRef.current;
    const i = trialIndexRef.current;
    if (i < n) return; // warmup — ignore clicks
    respondedRef.current = true;
    const seq = sequenceRef.current;
    const isMatch = seq[i] === seq[i - n];
    if (isMatch) {
      hitsRef.current += 1;
      setHits(hitsRef.current);
      setFeedback("hit");
    } else {
      falseAlarmsRef.current += 1;
      setFalseAlarms(falseAlarmsRef.current);
      setFeedback("fa");
    }
  };

  const share = () => {
    if (!last) return;
    void shareScore({
      testId: "n-back",
      scoreText: `${last.nLevel}-back · ${last.accuracy}% accuracy`,
    });
  };

  const isPersonalBest =
    last != null &&
    history.length > 1 &&
    (last.nLevel > Math.max(...history.slice(1).map((h) => h.nLevel)) ||
      last.accuracy === Math.max(...history.map((h) => h.accuracy)));

  const scoredTrial = Math.max(0, trialIndex - nLevelRef.current) + 1;

  return (
    <TestShell
      testName="N-Back"
      testId="n-back"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline={`Working memory · ${nLevel}-back`}
      instructions={
        <div className="space-y-3">
          <p>
            A tile lights up each round. Click{" "}
            <span className="text-primary">Match</span> if it's in the SAME
            position as{" "}
            <span className="text-foreground">{nLevel} rounds ago</span>.
          </p>
          <p className="text-xs uppercase tracking-widest">
            {TOTAL_TRIALS} scored rounds. Reach {PROMOTION_THRESHOLD}% to
            unlock {nLevel + 1}-back.
          </p>
        </div>
      }
      startLabel={`Start ${nLevel}-back`}
      active={
        <NBackPanel
          nLevel={nLevelRef.current || nLevel}
          activeCell={activeCell}
          showStim={showStim}
          feedback={feedback}
          trialIndex={trialIndex}
          scoredTrial={scoredTrial}
          hits={hits}
          falseAlarms={falseAlarms}
          onMatchClick={handleMatchClick}
        />
      }
      scoreLabel={`${last?.nLevel ?? nLevelRef.current}-back accuracy`}
      scoreValue={last ? last.accuracy : "—"}
      numericScore={last?.accuracy ?? null}
      scoreExtras={last ? { n_level: last.nLevel } : undefined}
      scoreUnit="%"
      scoreDetail={
        <ResultsDetail history={history} last={last} promoted={promoted} />
      }
      isPersonalBest={isPersonalBest}
    />
  );
}

function NBackPanel({
  nLevel,
  activeCell,
  showStim,
  feedback,
  trialIndex,
  scoredTrial,
  hits,
  falseAlarms,
  onMatchClick,
}: {
  nLevel: number;
  activeCell: number | null;
  showStim: boolean;
  feedback: "hit" | "miss" | "fa" | "cr" | null;
  trialIndex: number;
  scoredTrial: number;
  hits: number;
  falseAlarms: number;
  onMatchClick: () => void;
}) {
  const isWarmup = trialIndex < nLevel;
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-10 px-6 text-center">
      <div className="flex items-center gap-8 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <span>
          Level <span className="text-foreground tabular-nums">{nLevel}-back</span>
        </span>
        <span>
          {isWarmup ? "Warmup" : "Round"}{" "}
          <span className="text-foreground tabular-nums">
            {isWarmup
              ? `${trialIndex + 1}/${nLevel}`
              : `${Math.min(scoredTrial, TOTAL_TRIALS)}/${TOTAL_TRIALS}`}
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

      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 9 }).map((_, idx) => {
          const isActive = showStim && activeCell === idx;
          return (
            <div
              key={idx}
              className={cn(
                "h-20 w-20 rounded-lg border transition-colors duration-100 md:h-24 md:w-24",
                isActive
                  ? "border-primary/40 bg-primary shadow-[0_0_40px_-8px_hsl(var(--primary)/0.55)]"
                  : "border-border bg-surface",
              )}
            />
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-3">
        <Button
          size="lg"
          className="h-14 px-10 text-base"
          onClick={onMatchClick}
          disabled={isWarmup}
        >
          Match
        </Button>
        <p
          className={cn(
            "min-h-[1.25rem] text-xs uppercase tracking-[0.2em]",
            feedback === "hit" && "text-primary",
            feedback === "cr" && "text-primary/70",
            feedback === "miss" && "text-destructive",
            feedback === "fa" && "text-destructive",
            !feedback && "text-muted-foreground",
          )}
          aria-live="polite"
        >
          {feedback === "hit"
            ? "Hit"
            : feedback === "cr"
              ? "Correct rejection"
              : feedback === "miss"
                ? "Missed a match"
                : feedback === "fa"
                  ? "False alarm"
                  : isWarmup
                    ? "Watch the first tiles…"
                    : "Click Match if it repeats"}
        </p>
      </div>
    </div>
  );
}

function ResultsDetail({
  history,
  last,
  promoted,
}: {
  history: Result[];
  last: Result | null;
  promoted: boolean;
}) {
  return (
    <div className="mt-2 space-y-4">
      {last && (
        <p className="tabular-nums">
          {last.nLevel}-back · {last.hits} hits · {last.correctRejections}{" "}
          rejections · {last.misses} missed · {last.falseAlarms} false
        </p>
      )}
      {promoted && last && (
        <p className="text-sm text-primary">
          Unlocked {last.nLevel + 1}-back — try again to push further.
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
              {h.nLevel}-back · {h.accuracy}%
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
