import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { Button } from "@/components/ui/button";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";
import { ArrowLeft, ArrowRight } from "lucide-react";

const TOTAL_TRIALS = 24;
const MAX_CONSECUTIVE_WRONG = 3;
const MIN_ISI_MS = 500;
const MAX_ISI_MS = 1200;

type Dir = "left" | "right";
type Phase = "waiting" | "showing" | "gameover";

interface Trial {
  center: Dir;
  flankers: Dir;
  congruent: boolean;
}

interface TrialResult {
  correct: boolean;
  rt: number;
  congruent: boolean;
}

interface Attempt {
  avgRt: number;
  accuracy: number;
  interference: number | null;
  gameOver: boolean;
}

function buildTrials(): Trial[] {
  const half = TOTAL_TRIALS / 2;
  const trials: Trial[] = [];
  for (let i = 0; i < half; i++) {
    const d: Dir = Math.random() < 0.5 ? "left" : "right";
    trials.push({ center: d, flankers: d, congruent: true });
  }
  for (let i = 0; i < half; i++) {
    const d: Dir = Math.random() < 0.5 ? "left" : "right";
    trials.push({ center: d, flankers: d === "left" ? "right" : "left", congruent: false });
  }
  // Fisher–Yates shuffle
  for (let i = trials.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [trials[i], trials[j]] = [trials[j], trials[i]];
  }
  return trials;
}

const randInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

export function FlankerTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [phase, setPhase] = useState<Phase>("waiting");
  const [trialIdx, setTrialIdx] = useState(0);
  const [current, setCurrent] = useState<Trial | null>(null);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [last, setLast] = useState<Attempt | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);

  const trialsRef = useRef<Trial[]>([]);
  const resultsRef = useRef<TrialResult[]>([]);
  const streakRef = useRef(0);
  const shownAtRef = useRef<number | null>(null);
  const trialIdxRef = useRef(0);
  const isiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const acceptingRef = useRef(false);

  const clearTimers = () => {
    if (isiTimerRef.current) {
      clearTimeout(isiTimerRef.current);
      isiTimerRef.current = null;
    }
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const finish = useCallback((gameOver: boolean) => {
    clearTimers();
    acceptingRef.current = false;
    const results = resultsRef.current;
    const correct = results.filter((r) => r.correct);
    const avgRt =
      correct.length > 0
        ? Math.round(correct.reduce((s, r) => s + r.rt, 0) / correct.length)
        : 0;
    const accuracy =
      results.length > 0
        ? Math.round((correct.length / results.length) * 100)
        : 0;
    const cong = correct.filter((r) => r.congruent);
    const incong = correct.filter((r) => !r.congruent);
    const interference =
      cong.length > 0 && incong.length > 0
        ? Math.round(
            incong.reduce((s, r) => s + r.rt, 0) / incong.length -
              cong.reduce((s, r) => s + r.rt, 0) / cong.length,
          )
        : null;
    const attempt: Attempt = { avgRt, accuracy, interference, gameOver };
    setLast(attempt);
    setHistory((h) => [attempt, ...h].slice(0, 5));
    setState("results");
  }, []);

  const showNextTrial = useCallback(() => {
    const idx = trialIdxRef.current;
    if (idx >= trialsRef.current.length) {
      finish(false);
      return;
    }
    const trial = trialsRef.current[idx];
    setCurrent(trial);
    setPhase("showing");
    setFeedback(null);
    shownAtRef.current = performance.now();
    acceptingRef.current = true;
  }, [finish]);

  const scheduleNext = useCallback(() => {
    setPhase("waiting");
    setCurrent(null);
    acceptingRef.current = false;
    const delay = randInt(MIN_ISI_MS, MAX_ISI_MS);
    isiTimerRef.current = setTimeout(showNextTrial, delay);
  }, [showNextTrial]);

  const beginRound = useCallback(() => {
    clearTimers();
    trialsRef.current = buildTrials();
    resultsRef.current = [];
    streakRef.current = 0;
    trialIdxRef.current = 0;
    acceptingRef.current = false;
    shownAtRef.current = null;
    setTrialIdx(0);
    setCurrent(null);
    setFeedback(null);
    setPhase("waiting");
  }, []);

  const start = () => {
    beginRound();
    setState("active");
    // first trial after short initial delay
    isiTimerRef.current = setTimeout(showNextTrial, 700);
  };

  const retry = () => {
    beginRound();
    setState("active");
    isiTimerRef.current = setTimeout(showNextTrial, 700);
  };

  const answer = useCallback(
    (dir: Dir) => {
      if (!acceptingRef.current) return;
      const trial = trialsRef.current[trialIdxRef.current];
      if (!trial || shownAtRef.current == null) return;
      acceptingRef.current = false;
      const rt = performance.now() - shownAtRef.current;
      const correct = dir === trial.center;
      resultsRef.current.push({ correct, rt, congruent: trial.congruent });

      if (correct) {
        streakRef.current = 0;
      } else {
        streakRef.current += 1;
      }

      setFeedback(correct ? "correct" : "wrong");
      trialIdxRef.current += 1;
      setTrialIdx(trialIdxRef.current);

      if (streakRef.current >= MAX_CONSECUTIVE_WRONG) {
        feedbackTimerRef.current = setTimeout(() => finish(true), 350);
        return;
      }

      feedbackTimerRef.current = setTimeout(() => {
        if (trialIdxRef.current >= trialsRef.current.length) {
          finish(false);
        } else {
          scheduleNext();
        }
      }, 250);
    },
    [finish, scheduleNext],
  );

  // Keyboard support
  useEffect(() => {
    if (state !== "active") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        answer("left");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        answer("right");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, answer]);

  const share = () => {
    if (!last) return;
    void shareScore({
      testId: "flanker-test",
      scoreText: `${last.avgRt} ms avg (${last.accuracy}% accuracy)`,
    });
  };

  const isPersonalBest =
    last != null &&
    !last.gameOver &&
    history.length > 1 &&
    last.avgRt === Math.min(...history.filter((a) => !a.gameOver).map((a) => a.avgRt));

  return (
    <TestShell
      testName="Flanker Test"
      testId="flanker-test"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Respond to the middle arrow. Ignore the flankers."
      instructions={
        <div className="space-y-3">
          <p>
            Click <span className="text-foreground">LEFT</span> or{" "}
            <span className="text-foreground">RIGHT</span> to match the direction
            of the <span className="text-foreground">middle</span> arrow. Ignore
            the arrows around it.
          </p>
          <p className="text-xs uppercase tracking-widest">
            24 trials. Score = average reaction time on correct answers.
          </p>
          <p className="text-xs text-muted-foreground">
            Tip: arrow keys work too. 3 wrong in a row ends the test.
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <FlankerPanel
          trial={current}
          phase={phase}
          trialIdx={trialIdx}
          feedback={feedback}
          onAnswer={answer}
        />
      }
      scoreLabel={last?.gameOver ? "Too many errors" : "Avg reaction time"}
      scoreValue={
        last ? (last.gameOver ? "✕" : last.avgRt) : "—"
      }
      numericScore={last && !last.gameOver ? last.avgRt : null}
      scoreUnit={last?.gameOver ? undefined : "ms"}
      scoreDetail={<ResultsDetail history={history} last={last} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function FlankerPanel({
  trial,
  phase,
  trialIdx,
  feedback,
  onAnswer,
}: {
  trial: Trial | null;
  phase: Phase;
  trialIdx: number;
  feedback: "correct" | "wrong" | null;
  onAnswer: (d: Dir) => void;
}) {
  const arrows: Dir[] = trial
    ? [trial.flankers, trial.flankers, trial.center, trial.flankers, trial.flankers]
    : [];

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-12 px-6 text-center">
      <div className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        Trial {Math.min(trialIdx + (phase === "showing" ? 1 : 0), TOTAL_TRIALS)} / {TOTAL_TRIALS}
      </div>

      <div
        className={cn(
          "flex h-32 items-center justify-center gap-4 transition-colors",
          feedback === "correct" && "text-primary",
          feedback === "wrong" && "text-destructive",
          !feedback && "text-foreground",
        )}
      >
        {phase === "showing" && trial ? (
          arrows.map((d, i) => (
            <span
              key={i}
              className={cn(
                "font-display text-6xl font-bold md:text-7xl",
                i === 2 ? "opacity-100" : "opacity-80",
              )}
              aria-hidden
            >
              {d === "left" ? "←" : "→"}
            </span>
          ))
        ) : (
          <span className="font-display text-6xl text-muted-foreground/30">•</span>
        )}
      </div>

      <div className="flex items-center gap-4">
        <Button
          size="lg"
          variant="secondary"
          className="h-16 w-32"
          onClick={() => onAnswer("left")}
          aria-label="Left"
        >
          <ArrowLeft className="h-8 w-8" />
        </Button>
        <Button
          size="lg"
          variant="secondary"
          className="h-16 w-32"
          onClick={() => onAnswer("right")}
          aria-label="Right"
        >
          <ArrowRight className="h-8 w-8" />
        </Button>
      </div>
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        Match the middle arrow
      </p>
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
        <div className="space-y-1 tabular-nums">
          {last.gameOver ? (
            <p>3 wrong in a row — test ended early.</p>
          ) : (
            <>
              <p>{last.accuracy}% accuracy</p>
              {last.interference != null && (
                <p className="text-xs text-muted-foreground">
                  Interference cost: {last.interference > 0 ? "+" : ""}
                  {last.interference} ms · lower = better focus under distraction
                </p>
              )}
            </>
          )}
        </div>
      )}
      {history.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1.5">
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
              {a.gameOver ? "✕" : `${a.avgRt} ms`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
