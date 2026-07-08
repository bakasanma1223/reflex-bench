import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Phase = "show" | "input";

const START_LENGTH = 1;
const MS_PER_DIGIT = 1000;

const generateNumber = (length: number) => {
  // First digit non-zero so length is preserved when read back
  let s = String(1 + Math.floor(Math.random() * 9));
  for (let i = 1; i < length; i++) {
    s += Math.floor(Math.random() * 10);
  }
  return s;
};

export function NumberMemoryTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [phase, setPhase] = useState<Phase>("show");
  const [target, setTarget] = useState("");
  const [entry, setEntry] = useState("");
  const [length, setLength] = useState(START_LENGTH);
  const [remainingMs, setRemainingMs] = useState(0);
  const [lastEntry, setLastEntry] = useState<string | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  const clearAll = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    timerRef.current = null;
    rafRef.current = null;
  };
  useEffect(() => () => clearAll(), []);

  const beginRound = useCallback((len: number) => {
    clearAll();
    const num = generateNumber(len);
    setTarget(num);
    setEntry("");
    setLastEntry(null);
    setPhase("show");

    const duration = len * MS_PER_DIGIT;
    const startedAt = performance.now();
    setRemainingMs(duration);

    const tick = () => {
      const elapsed = performance.now() - startedAt;
      const rem = Math.max(0, duration - elapsed);
      setRemainingMs(rem);
      if (rem > 0) rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    timerRef.current = setTimeout(() => {
      setPhase("input");
      requestAnimationFrame(() => inputRef.current?.focus());
    }, duration);
  }, []);

  const start = () => {
    setLength(START_LENGTH);
    setHistory((h) => h); // no-op to keep session history across retries
    setState("active");
    beginRound(START_LENGTH);
  };

  const retry = () => {
    setLength(START_LENGTH);
    setState("active");
    beginRound(START_LENGTH);
  };

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (phase !== "input") return;
    const cleaned = entry.replace(/\D/g, "");
    setLastEntry(cleaned);

    if (cleaned === target) {
      const next = length + 1;
      setLength(next);
      beginRound(next);
    } else {
      // Score = longest number successfully remembered = current length - 1
      const reached = length - 1;
      setHistory((h) => [reached, ...h].slice(0, 5));
      setState("results");
    }
  };

  const share = () => {
    void shareScore({
      testId: "number-memory",
      scoreText: `${length - 1}-digit number`,
    });
  };

  const reached = length - 1;
  const isPersonalBest =
    history.length > 1 && reached > 0 && reached === Math.max(...history);

  return (
    <TestShell
      testName="Number Memory"
      testId="number-memory"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="How long a number can you hold in your head?"
      instructions={
        <div className="space-y-3">
          <p>
            A number appears on screen. Memorize it. When it disappears, type it
            back exactly.
          </p>
          <p className="text-xs uppercase tracking-widest">
            One extra digit every round · one wrong answer ends the run
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <NumberStage
          phase={phase}
          length={length}
          target={target}
          entry={entry}
          setEntry={setEntry}
          onSubmit={submit}
          remainingMs={remainingMs}
          inputRef={inputRef}
        />
      }
      scoreLabel="Longest remembered"
      scoreValue={reached}
      numericScore={reached > 0 ? reached : null}
      scoreUnit={reached === 1 ? "digit" : "digits"}
      scoreDetail={
        <ResultsDetail
          target={target}
          lastEntry={lastEntry}
          history={history}
        />
      }
      isPersonalBest={isPersonalBest}
    />
  );
}

function NumberStage({
  phase,
  length,
  target,
  entry,
  setEntry,
  onSubmit,
  remainingMs,
  inputRef,
}: {
  phase: Phase;
  length: number;
  target: string;
  entry: string;
  setEntry: (v: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  remainingMs: number;
  inputRef: React.MutableRefObject<HTMLInputElement | null>;
}) {
  const totalMs = length * MS_PER_DIGIT;
  const pct = totalMs > 0 ? (remainingMs / totalMs) * 100 : 0;

  return (
    <div className="flex w-full max-w-xl flex-col items-center px-6">
      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full transition-colors",
            phase === "show" ? "bg-primary animate-pulse" : "bg-muted",
          )}
        />
        <span className={phase === "show" ? "text-primary" : ""}>
          {phase === "show" ? "Memorize" : "Type it back"}
        </span>
        <span className="mx-2 h-3 w-px bg-border" />
        <span className="tabular-nums text-muted-foreground">
          Level <span className="text-foreground">{length}</span>
        </span>
      </div>

      {phase === "show" ? (
        <div className="mt-10 flex w-full flex-col items-center">
          <p className="score-readout break-all text-center text-primary">
            {target}
          </p>
          <div className="mt-10 h-1 w-full max-w-xs overflow-hidden rounded-full bg-muted">
            <div
              className="h-full bg-primary transition-[width] duration-75 ease-linear"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="mt-10 flex w-full flex-col items-center">
          <label className="text-sm text-muted-foreground">
            What was the number?
          </label>
          <Input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            value={entry}
            onChange={(e) => setEntry(e.target.value.replace(/\D/g, ""))}
            className="mt-4 h-16 w-full max-w-sm border-border bg-surface text-center font-display text-3xl tracking-widest tabular-nums md:text-4xl"
            aria-label="Enter the number"
          />
          <Button
            type="submit"
            size="lg"
            className="mt-8 h-12 px-8"
            disabled={entry.length === 0}
          >
            Submit
          </Button>
        </form>
      )}
    </div>
  );
}

function ResultsDetail({
  target,
  lastEntry,
  history,
}: {
  target: string;
  lastEntry: string | null;
  history: number[];
}) {
  return (
    <div className="mt-2 space-y-4">
      {lastEntry != null && (
        <div className="space-y-1.5 text-sm tabular-nums">
          <p>
            <span className="text-muted-foreground">You typed:</span>{" "}
            <span className="font-mono text-destructive">{lastEntry || "—"}</span>
          </p>
          <p>
            <span className="text-muted-foreground">Answer:</span>{" "}
            <span className="font-mono text-foreground">{target}</span>
          </p>
        </div>
      )}
      {history.length > 0 && (
        <div className="flex items-center justify-center gap-1.5">
          {history.map((n, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              {n}d
            </span>
          ))}
        </div>
      )}
</div>
  );
}
