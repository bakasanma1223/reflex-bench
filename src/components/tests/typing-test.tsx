import { useEffect, useMemo, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";

const PARAGRAPHS = [
  "The quick brown fox jumps over the lazy dog while a curious cat watches from a sunlit windowsill nearby, unblinking and quietly amused by the whole affair.",
  "Somewhere between the first sip of coffee and the second, the day starts to feel possible again, as if the small ritual itself were a kind of quiet promise.",
  "A good sentence has a spine and a heartbeat; it stands up straight, breathes on its own, and knows exactly when to stop before it starts saying too much.",
  "Cities look different at four in the morning, when the traffic lights still cycle for no one and the streets belong to bakers, joggers, and the occasional fox.",
  "Learning to type quickly is less about speed and more about rhythm, the way a drummer keeps time without ever seeming to think about the beat underneath.",
  "She kept a small notebook in her coat pocket for the ideas that arrive uninvited, usually on trains, sometimes in queues, almost never at the desk itself.",
  "The old library smelled of paper and rain, and every book on the shelf seemed to lean forward slightly, as if hoping to be the one you picked up today.",
  "Practice does not make perfect; it makes permanent, which is why paying attention to the small mistakes matters more than piling on hours of tired repetition.",
  "He wrote code the way other people wrote letters, slowly and with feeling, deleting more than he kept, chasing a clarity that only ever showed up after midnight.",
  "The best advice she ever received was almost embarrassingly simple: go outside, drink some water, and finish the sentence you were writing before you gave up.",
  "Mountains have a way of making problems look their actual size, which is usually smaller than the size they had grown to inside a warm and worried room.",
  "A test is just a mirror held up to a habit, and habits, unlike moods, respond very well to a little patience and a great deal of stubborn, cheerful practice.",
  "The train pulled out slowly, and the platform slid away as though the world itself had decided to leave, taking with it the smell of coffee and wet coats.",
  "Good design disappears; you notice it only when it fails, the way you notice a step in a staircase only after the one that was not quite where you expected.",
  "There is a particular kind of quiet that lives inside bookshops on rainy afternoons, thick and warm, and it does not exist anywhere else on the entire map.",
];

const pickParagraph = () =>
  PARAGRAPHS[Math.floor(Math.random() * PARAGRAPHS.length)];

type Result = { wpm: number; accuracy: number };

export function TypingTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [target, setTarget] = useState("");
  const [entry, setEntry] = useState("");
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  // Live elapsed timer
  useEffect(() => {
    if (state !== "active" || startedAt == null) return;
    const tick = () => {
      setElapsedMs(performance.now() - startedAt);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [state, startedAt]);

  const begin = () => {
    setTarget(pickParagraph());
    setEntry("");
    setStartedAt(null);
    setElapsedMs(0);
    setResult(null);
    setState("active");
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const handleChange = (v: string) => {
    if (state !== "active") return;
    // Prevent overshoot beyond target length
    const next = v.slice(0, target.length);
    if (startedAt == null && next.length > 0) {
      setStartedAt(performance.now());
    }
    setEntry(next);

    if (next.length === target.length) {
      // Finish
      const finishedAt = performance.now();
      const startTime = startedAt ?? finishedAt;
      const totalMs = finishedAt - startTime;
      let correct = 0;
      for (let i = 0; i < target.length; i++) {
        if (next[i] === target[i]) correct++;
      }
      const accuracy = target.length ? (correct / target.length) * 100 : 0;
      const minutes = totalMs / 60000;
      const words = target.length / 5;
      const wpm = minutes > 0 ? Math.round(words / minutes) : 0;
      setElapsedMs(totalMs);
      setResult({ wpm, accuracy });
      setHistory((h) => [wpm, ...h].slice(0, 5));
      setState("results");
    }
  };

  const share = () => {
    if (!result) return;
    void shareScore({
      testId: "typing-test",
      scoreText: `${result.wpm} WPM`,
      detail: `${result.accuracy.toFixed(1)}% accuracy`,
    });
  };

  const isPersonalBest =
    history.length > 1 &&
    result != null &&
    result.wpm === Math.max(...history);

  return (
    <TestShell
      testName="Typing Test"
      testId="typing-test"
      state={state}
      onStart={begin}
      onRetry={begin}
      onShare={share}
      tagline="How fast can your fingers keep up with your head?"
      instructions={
        <div className="space-y-3">
          <p>
            A short paragraph appears. Type it exactly as shown. The timer
            starts on your first keystroke and stops when you reach the end.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Score = words per minute · accuracy %
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <TypingStage
          target={target}
          entry={entry}
          onChange={handleChange}
          elapsedMs={elapsedMs}
          started={startedAt != null}
          inputRef={inputRef}
        />
      }
      scoreLabel="Speed"
      scoreValue={result?.wpm ?? 0}
      numericScore={result?.wpm ?? null}
      scoreUnit="wpm"
      scoreDetail={
        <ResultsDetail
          result={result}
          elapsedMs={elapsedMs}
          history={history}
        />
      }
      isPersonalBest={isPersonalBest}
    />
  );
}

function TypingStage({
  target,
  entry,
  onChange,
  elapsedMs,
  started,
  inputRef,
}: {
  target: string;
  entry: string;
  onChange: (v: string) => void;
  elapsedMs: number;
  started: boolean;
  inputRef: React.MutableRefObject<HTMLTextAreaElement | null>;
}) {
  const stats = useMemo(() => {
    let correct = 0;
    for (let i = 0; i < entry.length; i++) {
      if (entry[i] === target[i]) correct++;
    }
    const acc = entry.length ? (correct / entry.length) * 100 : 100;
    const minutes = elapsedMs / 60000;
    const words = entry.length / 5;
    const wpm = minutes > 0.02 ? Math.round(words / minutes) : 0;
    return { acc, wpm };
  }, [entry, target, elapsedMs]);

  const focusInput = () => inputRef.current?.focus();

  return (
    <div className="flex w-full max-w-3xl flex-col items-center px-6">
      <div className="flex w-full items-center justify-between text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              started ? "bg-primary animate-pulse" : "bg-muted",
            )}
          />
          <span className={started ? "text-primary" : ""}>
            {started ? "Typing" : "Start typing"}
          </span>
        </div>
        <div className="flex items-center gap-4 tabular-nums">
          <span>
            <span className="text-foreground">{(elapsedMs / 1000).toFixed(1)}</span>
            <span className="ml-1">s</span>
          </span>
          <span className="h-3 w-px bg-border" />
          <span>
            <span className="text-foreground">{stats.wpm}</span>
            <span className="ml-1">wpm</span>
          </span>
          <span className="h-3 w-px bg-border" />
          <span>
            <span className="text-foreground">{stats.acc.toFixed(0)}</span>
            <span className="ml-1">%</span>
          </span>
        </div>
      </div>

      <div
        onClick={focusInput}
        className="mt-8 w-full cursor-text rounded-2xl border border-border bg-surface p-6 font-mono text-lg leading-relaxed md:p-8 md:text-xl md:leading-relaxed"
      >
        {target.split("").map((ch, i) => {
          const typed = entry[i];
          const isCursor = i === entry.length;
          let cls = "text-muted-foreground/60";
          if (typed != null) {
            cls =
              typed === ch
                ? "text-foreground"
                : "text-destructive bg-destructive/15 rounded-sm";
          }
          return (
            <span
              key={i}
              className={cn(
                cls,
                isCursor &&
                  "border-l-2 border-primary -ml-[2px] animate-[pulse_1s_ease-in-out_infinite]",
                ch === " " && typed != null && typed !== ch && "bg-destructive/25",
              )}
            >
              {ch}
            </span>
          );
        })}
      </div>

      <textarea
        ref={inputRef}
        value={entry}
        onChange={(e) => onChange(e.target.value)}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label="Type the paragraph"
        className="sr-only"
      />
      <p className="mt-4 text-xs text-muted-foreground">
        Click the paragraph if the cursor loses focus.
      </p>
    </div>
  );
}

function ResultsDetail({
  result,
  elapsedMs,
  history,
}: {
  result: Result | null;
  elapsedMs: number;
  history: number[];
}) {
  if (!result) return null;
  return (
    <div className="mt-2 space-y-4">
      <div className="flex items-center justify-center gap-6 text-sm tabular-nums">
        <div>
          <span className="text-muted-foreground">Accuracy </span>
          <span className="font-mono text-foreground">
            {result.accuracy.toFixed(1)}%
          </span>
        </div>
        <span className="h-3 w-px bg-border" />
        <div>
          <span className="text-muted-foreground">Time </span>
          <span className="font-mono text-foreground">
            {(elapsedMs / 1000).toFixed(1)}s
          </span>
        </div>
      </div>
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
              {n}w
            </span>
          ))}
        </div>
      )}
</div>
  );
}
