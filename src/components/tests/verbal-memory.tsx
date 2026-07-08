import { useCallback, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Heart } from "lucide-react";
import { WORD_POOL } from "./verbal-memory-words";

const MAX_STRIKES = 3;
// Once we've built a pool of seen words, roll this % chance to repeat one
// instead of drawing a new word.
const REPEAT_CHANCE = 0.4;
const MIN_SEEN_BEFORE_REPEATS = 3;

type Verdict = "correct" | "wrong";

export function VerbalMemoryTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [word, setWord] = useState("");
  const [wordIsSeen, setWordIsSeen] = useState(false);
  const [score, setScore] = useState(0);
  const [strikes, setStrikes] = useState(0);
  const [lastVerdict, setLastVerdict] = useState<Verdict | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const seenRef = useRef<Set<string>>(new Set());
  const unseenPoolRef = useRef<string[]>([]);
  const lockRef = useRef(false);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resetSession = () => {
    seenRef.current = new Set();
    unseenPoolRef.current = [...WORD_POOL].sort(() => Math.random() - 0.5);
    setScore(0);
    setStrikes(0);
    setLastVerdict(null);
    lockRef.current = false;
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
  };

  const drawWord = useCallback(() => {
    const seen = seenRef.current;
    const unseen = unseenPoolRef.current;

    // Force a new word if we don't have enough seen words yet, or unseen is empty.
    const canRepeat = seen.size >= MIN_SEEN_BEFORE_REPEATS && seen.size > 0;
    const shouldRepeat =
      canRepeat && (unseen.length === 0 || Math.random() < REPEAT_CHANCE);

    if (shouldRepeat) {
      const arr = Array.from(seen);
      const pick = arr[Math.floor(Math.random() * arr.length)];
      setWord(pick);
      setWordIsSeen(true);
    } else if (unseen.length > 0) {
      const pick = unseen.pop()!;
      setWord(pick);
      setWordIsSeen(false);
    } else {
      // Fallback: nothing new left, repeat.
      const arr = Array.from(seen);
      const pick = arr[Math.floor(Math.random() * arr.length)];
      setWord(pick);
      setWordIsSeen(true);
    }
  }, []);

  const start = () => {
    resetSession();
    setState("active");
    drawWord();
  };

  const retry = () => start();

  const answer = (guess: "seen" | "new") => {
    if (lockRef.current) return;
    const correct = guess === (wordIsSeen ? "seen" : "new");

    // Mark this word as seen now that the user has committed an answer.
    seenRef.current.add(word);

    setLastVerdict(correct ? "correct" : "wrong");
    lockRef.current = true;

    if (correct) {
      setScore((s) => s + 1);
    } else {
      const nextStrikes = strikes + 1;
      setStrikes(nextStrikes);
      if (nextStrikes >= MAX_STRIKES) {
        // Game over: finalize with current score (correct not incremented).
        const finalScore = score;
        setHistory((h) => [finalScore, ...h].slice(0, 5));
        flashTimerRef.current = setTimeout(() => {
          setState("results");
        }, 550);
        return;
      }
    }

    flashTimerRef.current = setTimeout(() => {
      setLastVerdict(null);
      lockRef.current = false;
      drawWord();
    }, 250);
  };

  const share = () => {
    void shareScore({
      testId: "verbal-memory",
      scoreText: `${score} words`,
    });
  };

  const isPersonalBest =
    history.length > 1 && score > 0 && score === Math.max(...history);

  return (
    <TestShell
      testName="Verbal Memory"
      testId="verbal-memory"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="How many words can you keep in mind at once?"
      instructions={
        <div className="space-y-3">
          <p>
            You'll see one word at a time. Tap{" "}
            <span className="text-primary">SEEN</span> if it has already
            appeared this session, or <span className="text-primary">NEW</span>{" "}
            if it hasn't.
          </p>
          <p className="text-xs uppercase tracking-widest">
            3 mistakes and the run ends
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <VerbalStage
          word={word}
          score={score}
          strikes={strikes}
          verdict={lastVerdict}
          onAnswer={answer}
        />
      }
      scoreLabel="Words remembered"
      scoreValue={score}
      numericScore={score > 0 ? score : null}
      scoreDetail={<ResultsDetail score={score} history={history} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function VerbalStage({
  word,
  score,
  strikes,
  verdict,
  onAnswer,
}: {
  word: string;
  score: number;
  strikes: number;
  verdict: Verdict | null;
  onAnswer: (g: "seen" | "new") => void;
}) {
  return (
    <div className="flex w-full max-w-xl flex-col items-center px-6">
      <div className="flex items-center gap-4 text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <span className="tabular-nums">
          Score <span className="text-foreground">{score}</span>
        </span>
        <span className="h-3 w-px bg-border" />
        <span className="flex items-center gap-1.5">
          Lives
          <span className="ml-1 flex items-center gap-1">
            {Array.from({ length: MAX_STRIKES }).map((_, i) => {
              const lost = i < strikes;
              return (
                <Heart
                  key={i}
                  className={cn(
                    "h-3.5 w-3.5 transition-colors",
                    lost
                      ? "text-muted opacity-40"
                      : "fill-destructive text-destructive",
                  )}
                  strokeWidth={2}
                />
              );
            })}
          </span>
        </span>
      </div>

      <div
        className={cn(
          "mt-10 flex h-40 w-full items-center justify-center rounded-2xl border bg-surface px-6 transition-colors",
          verdict === "correct" && "border-primary/60 bg-primary/10",
          verdict === "wrong" && "border-destructive/60 bg-destructive/15",
          !verdict && "border-border",
        )}
      >
        <p
          className={cn(
            "text-center font-display text-4xl font-bold tracking-tight md:text-6xl",
            verdict === "correct" && "text-primary",
            verdict === "wrong" && "text-destructive",
          )}
        >
          {word}
        </p>
      </div>

      <div className="mt-8 grid w-full max-w-md grid-cols-2 gap-3">
        <Button
          size="lg"
          variant="secondary"
          className="h-14 text-base font-semibold tracking-widest"
          onClick={() => onAnswer("seen")}
          disabled={!!verdict}
        >
          SEEN
        </Button>
        <Button
          size="lg"
          className="h-14 text-base font-semibold tracking-widest"
          onClick={() => onAnswer("new")}
          disabled={!!verdict}
        >
          NEW
        </Button>
      </div>
      <p className="mt-4 text-xs uppercase tracking-widest text-muted-foreground">
        Keyboard-friendly buttons · one word at a time
      </p>
    </div>
  );
}

function ResultsDetail({
  score,
  history,
}: {
  score: number;
  history: number[];
}) {
  return (
    <div className="mt-2 space-y-4">
      <p className="tabular-nums">
        {score === 0
          ? "Warmed up? Give it another shot."
          : `You correctly identified ${score} word${score === 1 ? "" : "s"}.`}
      </p>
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
              {n}
            </span>
          ))}
        </div>
      )}
</div>
  );
}
