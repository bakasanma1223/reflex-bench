import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";

const DURATION_MS = 60_000;

interface Problem {
  text: string;
  answer: number;
}

interface Attempt {
  correct: number;
  wrong: number;
  accuracy: number;
}

const randInt = (min: number, max: number) =>
  Math.floor(Math.random() * (max - min + 1)) + min;

function makeProblem(): Problem {
  const op = Math.random();
  if (op < 0.4) {
    const a = randInt(2, 99);
    const b = randInt(2, 99);
    return { text: `${a} + ${b}`, answer: a + b };
  }
  if (op < 0.75) {
    const a = randInt(10, 99);
    const b = randInt(2, a);
    return { text: `${a} − ${b}`, answer: a - b };
  }
  const a = randInt(2, 9);
  const b = randInt(2, 20);
  return { text: `${a} × ${b}`, answer: a * b };
}

export function MathReflexTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [problem, setProblem] = useState<Problem>(() => makeProblem());
  const [input, setInput] = useState("");
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [remainingMs, setRemainingMs] = useState(DURATION_MS);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [last, setLast] = useState<Attempt | null>(null);
  const [history, setHistory] = useState<Attempt[]>([]);

  const startedAtRef = useRef<number | null>(null);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);
  const correctRef = useRef(0);
  const wrongRef = useRef(0);
  const problemRef = useRef(problem);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    problemRef.current = problem;
  }, [problem]);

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
    const c = correctRef.current;
    const w = wrongRef.current;
    const total = c + w;
    const accuracy = total > 0 ? Math.round((c / total) * 100) : 0;
    const attempt: Attempt = { correct: c, wrong: w, accuracy };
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
    correctRef.current = 0;
    wrongRef.current = 0;
    startedAtRef.current = null;
    setCorrect(0);
    setWrong(0);
    setInput("");
    setFeedback(null);
    setRemainingMs(DURATION_MS);
    setProblem(makeProblem());
  }, []);

  const start = () => {
    beginRound();
    setState("active");
  };

  const retry = () => {
    beginRound();
    setState("active");
  };

  useEffect(() => {
    if (state === "active") {
      // Focus input on entering active state.
      const t = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [state]);

  const submit = useCallback(
    (value: string) => {
      const trimmed = value.trim();
      if (trimmed === "" || trimmed === "-") return;
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed)) return;
      if (parsed === problemRef.current.answer) {
        correctRef.current += 1;
        setCorrect(correctRef.current);
        setFeedback("correct");
      } else {
        wrongRef.current += 1;
        setWrong(wrongRef.current);
        setFeedback("wrong");
      }
      setInput("");
      setProblem(makeProblem());
      // clear feedback shortly after
      window.setTimeout(() => setFeedback(null), 180);
    },
    [],
  );

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    // Allow digits and a leading '-'.
    const cleaned = raw.replace(/[^\d-]/g, "").replace(/(?!^)-/g, "");
    setInput(cleaned);

    // First keystroke starts the timer.
    if (startedAtRef.current == null && cleaned.length > 0) {
      startedAtRef.current = performance.now();
      endTimerRef.current = setTimeout(finish, DURATION_MS);
      rafRef.current = requestAnimationFrame(tick);
    }

    // Auto-submit once digit count matches the answer's digit count.
    const answerDigits = Math.abs(problemRef.current.answer).toString().length;
    const inputDigits = cleaned.replace("-", "").length;
    if (inputDigits >= answerDigits && cleaned !== "-") {
      submit(cleaned);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      submit(input);
    }
  };

  const share = () => {
    if (!last) return;
    void shareScore({
      testId: "math-reflex",
      scoreText: `${last.correct} solved in 60s (${last.accuracy}% accuracy)`,
    });
  };

  const isPersonalBest =
    last != null &&
    history.length > 1 &&
    last.correct === Math.max(...history.map((a) => a.correct));

  const started = startedAtRef.current != null;
  const secondsLeft = Math.ceil(remainingMs / 1000);

  return (
    <TestShell
      testName="Math Reflex"
      testId="math-reflex"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Solve as many problems as you can in 60 seconds."
      instructions={
        <div className="space-y-3">
          <p>
            Type the answer and hit{" "}
            <span className="text-foreground">Enter</span>. Timer starts on your
            first keystroke.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Score = correct answers in 60s.
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <MathPanel
          problem={problem}
          input={input}
          correct={correct}
          wrong={wrong}
          secondsLeft={secondsLeft}
          started={started}
          feedback={feedback}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          inputRef={inputRef}
        />
      }
      scoreLabel="Correct answers"
      scoreValue={last ? last.correct : "—"}
      numericScore={last?.correct ?? null}
      scoreUnit="solved"
      scoreDetail={<ResultsDetail history={history} last={last} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function MathPanel({
  problem,
  input,
  correct,
  wrong,
  secondsLeft,
  started,
  feedback,
  onChange,
  onKeyDown,
  inputRef,
}: {
  problem: Problem;
  input: string;
  correct: number;
  wrong: number;
  secondsLeft: number;
  started: boolean;
  feedback: "correct" | "wrong" | null;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-10 px-6 text-center">
      <div className="flex items-center gap-10">
        <Stat label="Time" value={started ? `${secondsLeft}s` : "60s"} />
        <Stat label="Correct" value={correct} highlight />
        <Stat label="Wrong" value={wrong} />
      </div>
      <div
        className={cn(
          "font-display text-7xl font-bold tabular-nums tracking-tight transition-colors md:text-8xl",
          feedback === "correct" && "text-primary",
          feedback === "wrong" && "text-destructive",
        )}
      >
        {problem.text}
      </div>
      <input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        pattern="-?[0-9]*"
        autoComplete="off"
        aria-label="Answer"
        value={input}
        onChange={onChange}
        onKeyDown={onKeyDown}
        className={cn(
          "w-64 rounded-xl border-2 bg-surface px-4 py-3 text-center font-mono text-4xl tabular-nums outline-none transition-colors",
          feedback === "correct"
            ? "border-primary"
            : feedback === "wrong"
              ? "border-destructive"
              : "border-border focus:border-primary",
        )}
      />
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        {started ? "Keep going…" : "First keystroke starts the timer"}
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
          "font-display text-4xl font-bold tabular-nums tracking-tight md:text-5xl",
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
          {last.correct} correct · {last.wrong} wrong · {last.accuracy}% accuracy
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
              {a.correct} · {a.accuracy}%
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
