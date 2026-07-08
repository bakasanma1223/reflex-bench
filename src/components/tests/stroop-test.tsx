import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";

const TOTAL_ROUNDS = 20;
const MATCH_PROBABILITY = 0.3;

type ColorKey = "red" | "blue" | "green" | "yellow";

const COLORS: { key: ColorKey; label: string; className: string }[] = [
  { key: "red", label: "RED", className: "text-red-500" },
  { key: "blue", label: "BLUE", className: "text-blue-500" },
  { key: "green", label: "GREEN", className: "text-green-500" },
  { key: "yellow", label: "YELLOW", className: "text-yellow-400" },
];

interface Round {
  word: ColorKey; // the text shown
  ink: ColorKey; // the color it's rendered in (the correct answer)
}

function nextRound(): Round {
  const ink = COLORS[Math.floor(Math.random() * COLORS.length)].key;
  const matches = Math.random() < MATCH_PROBABILITY;
  if (matches) return { word: ink, ink };
  const others = COLORS.filter((c) => c.key !== ink);
  const word = others[Math.floor(Math.random() * others.length)].key;
  return { word, ink };
}

export function StroopTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [round, setRound] = useState<Round>(() => nextRound());
  const [roundIndex, setRoundIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [correctTimes, setCorrectTimes] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [last, setLast] = useState<{ avgMs: number; accuracy: number } | null>(
    null,
  );
  const [history, setHistory] = useState<{ avgMs: number; accuracy: number }[]>(
    [],
  );

  const roundStartRef = useRef<number>(performance.now());
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lockedRef = useRef(false);

  const clearFeedbackTimer = () => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  };

  useEffect(() => () => clearFeedbackTimer(), []);

  const beginTest = useCallback(() => {
    clearFeedbackTimer();
    lockedRef.current = false;
    setRoundIndex(0);
    setCorrectCount(0);
    setCorrectTimes([]);
    setFeedback(null);
    const r = nextRound();
    setRound(r);
    roundStartRef.current = performance.now();
  }, []);

  const start = () => {
    beginTest();
    setState("active");
  };

  const retry = () => {
    beginTest();
    setState("active");
  };

  const finish = useCallback(
    (times: number[], correct: number) => {
      const avgMs =
        times.length > 0
          ? Math.round(times.reduce((a, b) => a + b, 0) / times.length)
          : 0;
      const accuracy = Math.round((correct / TOTAL_ROUNDS) * 100);
      const result = { avgMs, accuracy };
      setLast(result);
      setHistory((h) => [result, ...h].slice(0, 5));
      setState("results");
    },
    [],
  );

  const handleAnswer = (choice: ColorKey) => {
    if (lockedRef.current) return;
    lockedRef.current = true;

    const elapsed = performance.now() - roundStartRef.current;
    const isCorrect = choice === round.ink;

    const nextTimes = isCorrect ? [...correctTimes, elapsed] : correctTimes;
    const nextCorrect = isCorrect ? correctCount + 1 : correctCount;
    if (isCorrect) {
      setCorrectTimes(nextTimes);
      setCorrectCount(nextCorrect);
    }
    setFeedback(isCorrect ? "correct" : "wrong");

    const nextIndex = roundIndex + 1;

    feedbackTimerRef.current = setTimeout(() => {
      setFeedback(null);
      if (nextIndex >= TOTAL_ROUNDS) {
        finish(nextTimes, nextCorrect);
        return;
      }
      setRoundIndex(nextIndex);
      setRound(nextRound());
      roundStartRef.current = performance.now();
      lockedRef.current = false;
    }, 250);
  };

  const share = () => {
    if (!last) return;
    void shareScore({
      testId: "stroop-test",
      scoreText: `${last.avgMs}ms avg · ${last.accuracy}% accuracy`,
    });
  };

  const isPersonalBest =
    last != null &&
    history.length > 1 &&
    last.avgMs === Math.min(...history.map((h) => h.avgMs));

  const inkClass =
    COLORS.find((c) => c.key === round.ink)?.className ?? "text-foreground";
  const wordLabel = COLORS.find((c) => c.key === round.word)?.label ?? "";

  return (
    <TestShell
      testName="Stroop Test"
      testId="stroop-test"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Name the ink color, not the word."
      instructions={
        <div className="space-y-3">
          <p>
            A color name will appear, written in a color. Click the button
            matching the <span className="text-foreground">INK COLOR</span>,
            not the word.
          </p>
          <p className="text-xs uppercase tracking-widest">
            20 rounds. Wrong clicks count as misses but don't end the test.
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <StroopPanel
          wordLabel={wordLabel}
          inkClass={inkClass}
          feedback={feedback}
          roundIndex={roundIndex}
          correctCount={correctCount}
          onAnswer={handleAnswer}
        />
      }
      scoreLabel="Avg response"
      scoreValue={last ? last.avgMs : "—"}
      numericScore={last?.avgMs ?? null}
      scoreUnit="ms"
      scoreDetail={<ResultsDetail history={history} last={last} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function StroopPanel({
  wordLabel,
  inkClass,
  feedback,
  roundIndex,
  correctCount,
  onAnswer,
}: {
  wordLabel: string;
  inkClass: string;
  feedback: "correct" | "wrong" | null;
  roundIndex: number;
  correctCount: number;
  onAnswer: (c: ColorKey) => void;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-12 px-6 text-center">
      <div className="flex items-center gap-10 text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <span>
          Round{" "}
          <span className="text-foreground tabular-nums">
            {roundIndex + 1}/{TOTAL_ROUNDS}
          </span>
        </span>
        <span>
          Correct{" "}
          <span className="text-foreground tabular-nums">{correctCount}</span>
        </span>
      </div>

      <div
        className={cn(
          "font-display text-7xl font-bold tracking-tight transition-transform md:text-8xl",
          inkClass,
          feedback === "correct" && "scale-105",
          feedback === "wrong" && "-translate-x-1 opacity-70",
        )}
        aria-live="polite"
      >
        {wordLabel}
      </div>

      <div className="grid w-full max-w-md grid-cols-2 gap-3 sm:grid-cols-4">
        {COLORS.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => onAnswer(c.key)}
            disabled={feedback !== null}
            className={cn(
              "rounded-lg border border-border bg-surface px-4 py-4 text-sm font-semibold uppercase tracking-widest transition-all",
              "hover:-translate-y-0.5 hover:border-primary/50 hover:bg-surface-elevated",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              "disabled:cursor-not-allowed disabled:opacity-60",
              c.className,
            )}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ResultsDetail({
  history,
  last,
}: {
  history: { avgMs: number; accuracy: number }[];
  last: { avgMs: number; accuracy: number } | null;
}) {
  return (
    <div className="mt-2 space-y-4">
      {last && (
        <p className="tabular-nums">
          Accuracy:{" "}
          <span className="text-foreground">{last.accuracy}%</span>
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
              {h.avgMs}ms · {h.accuracy}%
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
