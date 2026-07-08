import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";
import { nextGridIndex } from "@/lib/grid-keyboard-nav";

type Phase = "watch" | "input";

const GRID = 9;
const BASE_FLASH_MS = 600;
const BASE_GAP_MS = 260;
const MIN_FLASH_MS = 260;
const MIN_GAP_MS = 120;
const SPEEDUP_PER_LEVEL = 28;

const randomTile = () => Math.floor(Math.random() * GRID);

export function SequenceMemoryTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [sequence, setSequence] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>("watch");
  const [litTile, setLitTile] = useState<number | null>(null);
  const [inputIndex, setInputIndex] = useState(0);
  const [flashWrong, setFlashWrong] = useState<number | null>(null);
  const [level, setLevel] = useState(0); // level reached at game-over
  const [history, setHistory] = useState<number[]>([]);

  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);

  const clearAllTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  const schedule = (fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timersRef.current.push(t);
  };

  useEffect(() => () => clearAllTimers(), []);

  const playSequence = useCallback((seq: number[]) => {
    clearAllTimers();
    setPhase("watch");
    setLitTile(null);
    setInputIndex(0);

    const flashMs = Math.max(MIN_FLASH_MS, BASE_FLASH_MS - seq.length * SPEEDUP_PER_LEVEL);
    const gapMs = Math.max(MIN_GAP_MS, BASE_GAP_MS - seq.length * (SPEEDUP_PER_LEVEL / 2));

    let elapsed = 400; // brief pause before first flash
    seq.forEach((tile) => {
      schedule(() => setLitTile(tile), elapsed);
      schedule(() => setLitTile(null), elapsed + flashMs);
      elapsed += flashMs + gapMs;
    });
    schedule(() => setPhase("input"), elapsed);
  }, []);

  const startGame = () => {
    const first = [randomTile()];
    setSequence(first);
    setState("active");
    playSequence(first);
  };

  const retry = () => {
    setLevel(0);
    startGame();
  };

  const handleTileClick = (idx: number) => {
    if (phase !== "input") return;

    if (idx !== sequence[inputIndex]) {
      // Wrong click — game over
      clearAllTimers();
      setFlashWrong(idx);
      const reached = sequence.length - 1; // last completed round
      setLevel(reached);
      setHistory((h) => [reached, ...h].slice(0, 5));
      schedule(() => {
        setFlashWrong(null);
        setState("results");
      }, 700);
      return;
    }

    // Correct click — flash briefly
    setLitTile(idx);
    schedule(() => setLitTile(null), 150);

    if (inputIndex + 1 === sequence.length) {
      // Completed this round → advance
      schedule(() => {
        const next = [...sequence, randomTile()];
        setSequence(next);
        playSequence(next);
      }, 550);
    } else {
      setInputIndex(inputIndex + 1);
    }
  };

  const share = () =>
    void shareScore({
      testId: "sequence-memory",
      scoreText: `Level ${level}`,
    });

  const isPersonalBest =
    history.length > 1 && level > 0 && level === Math.max(...history);

  const currentLevel = state === "active" ? sequence.length : level;

  return (
    <TestShell
      testName="Sequence Memory"
      testId="sequence-memory"
      state={state}
      onStart={startGame}
      onRetry={retry}
      onShare={share}
      tagline="Remember the pattern. Play it back."
      instructions={
        <div className="space-y-3">
          <p>
            Tiles will light up in a sequence. When it's your turn, click them
            back in the same order.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Each round adds one tile — and gets faster.
          </p>
          <p className="text-xs uppercase tracking-widest text-primary/80">
            Keyboard: arrow keys to move · Enter or Space to select
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <SequenceStage
          level={currentLevel}
          phase={phase}
          litTile={litTile}
          flashWrong={flashWrong}
          onTile={handleTileClick}
        />
      }
      scoreLabel="Level reached"
      scoreValue={level}
      numericScore={level > 0 ? level : null}
      scoreDetail={<ResultsDetail history={history} last={level} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function SequenceStage({
  level,
  phase,
  litTile,
  flashWrong,
  onTile,
}: {
  level: number;
  phase: Phase;
  litTile: number | null;
  flashWrong: number | null;
  onTile: (i: number) => void;
}) {
  const [focused, setFocused] = useState(0);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const moveFocus = (i: number) => {
    setFocused(i);
    btnRefs.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const next = nextGridIndex(e.key, {
      rows: 3,
      cols: 3,
      index: i,
      ctrlKey: e.ctrlKey,
    });
    if (next != null) {
      e.preventDefault();
      moveFocus(next);
    }
  };

  return (
    <div className="flex flex-col items-center">
      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full transition-colors",
            phase === "watch" ? "bg-primary animate-pulse" : "bg-muted",
          )}
        />
        <span className={phase === "watch" ? "text-primary" : ""}>
          {phase === "watch" ? "Watch" : "Your turn"}
        </span>
        <span className="mx-2 h-3 w-px bg-border" />
        <span className="tabular-nums text-muted-foreground">
          Level <span className="text-foreground">{level}</span>
        </span>
      </div>

      <div
        role="grid"
        aria-label="Sequence memory tiles"
        className="mt-8 grid grid-cols-3 gap-3 md:gap-4"
      >
        {Array.from({ length: GRID }).map((_, i) => {
          const isLit = litTile === i;
          const isWrong = flashWrong === i;
          const clickable = phase === "input" && flashWrong == null;
          return (
            <button
              key={i}
              ref={(el) => {
                btnRefs.current[i] = el;
              }}
              disabled={!clickable}
              tabIndex={focused === i ? 0 : -1}
              onClick={() => onTile(i)}
              onFocus={() => setFocused(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              aria-label={`Tile ${i + 1}`}
              className={cn(
                "h-20 w-20 rounded-xl border transition-all duration-100 md:h-28 md:w-28",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isWrong
                  ? "scale-95 border-destructive bg-destructive/80"
                  : isLit
                    ? "scale-[1.03] border-primary bg-primary shadow-[var(--shadow-glow)]"
                    : "border-border bg-surface",
                clickable && !isLit && !isWrong && "hover:bg-surface-elevated hover:border-border/80 cursor-pointer",
                !clickable && "cursor-default",
              )}
            />
          );
        })}
      </div>

      <p className="mt-8 max-w-xs text-center text-sm text-muted-foreground">
        {phase === "watch"
          ? "Memorize the sequence…"
          : "Click or use arrow keys + Enter."}
      </p>
    </div>
  );
}

function ResultsDetail({ history, last }: { history: number[]; last: number }) {
  return (
    <div className="mt-2 space-y-4">
      <p className="tabular-nums">
        {last === 0
          ? "First tile tripped you up — try again."
          : `You remembered ${last} tile${last === 1 ? "" : "s"} in a row.`}
      </p>
      {history.length > 0 && (
        <div className="flex items-center justify-center gap-1.5">
          {history.map((lv, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              Lv {lv}
            </span>
          ))}
        </div>
      )}
</div>
  );
}
