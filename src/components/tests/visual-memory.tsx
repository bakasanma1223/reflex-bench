import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";
import { Heart } from "lucide-react";
import { nextGridIndex } from "@/lib/grid-keyboard-nav";

type Phase = "watch" | "input" | "cleared" | "gameover";

const PEEK_MS = 2000;
const MAX_STRIKES = 3;
const MAX_GRID = 7;

const gridSizeForLevel = (level: number) =>
  Math.min(MAX_GRID, 3 + Math.floor((level - 1) / 2));

const tilesForLevel = (level: number) => {
  const grid = gridSizeForLevel(level);
  const total = grid * grid;
  return Math.min(total - 1, level + 2); // level 1 → 3 tiles
};

const pickPattern = (size: number, count: number): Set<number> => {
  const total = size * size;
  const pool = Array.from({ length: total }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return new Set(pool.slice(0, count));
};

export function VisualMemoryTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [level, setLevel] = useState(1);
  const [grid, setGrid] = useState(gridSizeForLevel(1));
  const [pattern, setPattern] = useState<Set<number>>(new Set());
  const [phase, setPhase] = useState<Phase>("watch");
  const [correctClicks, setCorrectClicks] = useState<Set<number>>(new Set());
  const [wrongFlash, setWrongFlash] = useState<number | null>(null);
  const [strikes, setStrikes] = useState(0);
  const [reached, setReached] = useState(0);
  const [history, setHistory] = useState<number[]>([]);

  const timersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  const schedule = (fn: () => void, ms: number) => {
    const t = setTimeout(fn, ms);
    timersRef.current.push(t);
  };
  useEffect(() => () => clearTimers(), []);

  const beginLevel = useCallback((lv: number) => {
    clearTimers();
    const size = gridSizeForLevel(lv);
    const count = tilesForLevel(lv);
    const p = pickPattern(size, count);
    setGrid(size);
    setPattern(p);
    setCorrectClicks(new Set());
    setWrongFlash(null);
    setPhase("watch");
    schedule(() => setPhase("input"), PEEK_MS);
  }, []);

  const start = () => {
    clearTimers();
    setLevel(1);
    setStrikes(0);
    setState("active");
    beginLevel(1);
  };

  const retry = () => start();

  const endGame = useCallback((finalLevel: number) => {
    clearTimers();
    setReached(finalLevel);
    setHistory((h) => [finalLevel, ...h].slice(0, 5));
    setPhase("gameover");
    schedule(() => setState("results"), 700);
  }, []);

  const handleTileClick = (cell: number) => {
    if (phase !== "input") return;
    if (correctClicks.has(cell)) return;

    if (pattern.has(cell)) {
      const nextCorrect = new Set(correctClicks);
      nextCorrect.add(cell);
      setCorrectClicks(nextCorrect);

      if (nextCorrect.size === pattern.size) {
        // Round complete → advance
        setPhase("cleared");
        schedule(() => {
          const lv = level + 1;
          setLevel(lv);
          beginLevel(lv);
        }, 550);
      }
    } else {
      // Wrong click
      setWrongFlash(cell);
      schedule(() => setWrongFlash(null), 350);

      const nextStrikes = strikes + 1;
      setStrikes(nextStrikes);
      if (nextStrikes >= MAX_STRIKES) {
        // Score = highest level reached (level of the run when they died)
        endGame(level - 1 >= 0 ? level - 1 : 0);
      }
    }
  };

  const share = () =>
    void shareScore({
      testId: "visual-memory",
      scoreText: `Level ${reached}`,
    });

  const isPersonalBest =
    history.length > 1 && reached > 0 && reached === Math.max(...history);

  return (
    <TestShell
      testName="Visual Memory"
      testId="visual-memory"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Memorize the pattern. Click it back."
      instructions={
        <div className="space-y-3">
          <p>
            Highlighted squares flash for 2 seconds. When they disappear, click
            every square that was lit.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Grid grows each level · 3 mistakes and the run ends
          </p>
          <p className="text-xs uppercase tracking-widest text-primary/80">
            Keyboard: arrow keys to move · Enter or Space to select
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <VisualStage
          grid={grid}
          pattern={pattern}
          phase={phase}
          correctClicks={correctClicks}
          wrongFlash={wrongFlash}
          level={level}
          strikes={strikes}
          onTile={handleTileClick}
        />
      }
      scoreLabel="Level reached"
      scoreValue={reached}
      numericScore={reached > 0 ? reached : null}
      scoreDetail={<ResultsDetail reached={reached} history={history} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function VisualStage({
  grid,
  pattern,
  phase,
  correctClicks,
  wrongFlash,
  level,
  strikes,
  onTile,
}: {
  grid: number;
  pattern: Set<number>;
  phase: Phase;
  correctClicks: Set<number>;
  wrongFlash: number | null;
  level: number;
  strikes: number;
  onTile: (i: number) => void;
}) {
  const total = grid * grid;
  const [focused, setFocused] = useState(0);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Reset focus target when the grid resizes between levels.
  useEffect(() => {
    setFocused(0);
  }, [grid, level]);

  const moveFocus = (i: number) => {
    setFocused(i);
    btnRefs.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const next = nextGridIndex(e.key, {
      rows: grid,
      cols: grid,
      index: i,
      ctrlKey: e.ctrlKey,
    });
    if (next != null) {
      e.preventDefault();
      moveFocus(next);
    }
  };


  return (
    <div className="flex w-full max-w-3xl flex-col items-center px-4">
      <div className="flex items-center gap-4 text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <span
          className={cn(
            "flex items-center gap-2",
            phase === "watch" && "text-primary",
            phase === "cleared" && "text-record",
          )}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full transition-colors",
              phase === "watch"
                ? "bg-primary animate-pulse"
                : phase === "cleared"
                  ? "bg-record"
                  : "bg-muted",
            )}
          />
          {phase === "watch"
            ? "Memorize"
            : phase === "cleared"
              ? "Cleared"
              : phase === "gameover"
                ? "Game over"
                : "Your turn"}
        </span>
        <span className="h-3 w-px bg-border" />
        <span className="tabular-nums">
          Level <span className="text-foreground">{level}</span>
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
        key={`grid-${grid}-${level}`}
        role="grid"
        aria-label="Visual memory tiles"
        className="mt-8 grid w-full max-w-lg gap-1.5 md:gap-2 animate-fade-in"
        style={{
          gridTemplateColumns: `repeat(${grid}, minmax(0, 1fr))`,
          aspectRatio: "1 / 1",
        }}
      >
        {Array.from({ length: total }).map((_, cell) => {
          const inPattern = pattern.has(cell);
          const isLit = phase === "watch" && inPattern;
          const isRevealed = correctClicks.has(cell);
          const isWrong = wrongFlash === cell;
          const isClickable = phase === "input";

          return (
            <button
              key={cell}
              type="button"
              ref={(el) => {
                btnRefs.current[cell] = el;
              }}
              disabled={!isClickable}
              tabIndex={focused === cell ? 0 : -1}
              onClick={() => onTile(cell)}
              onFocus={() => setFocused(cell)}
              onKeyDown={(e) => onKeyDown(e, cell)}
              aria-label={`Cell ${cell + 1}`}
              className={cn(
                "rounded-md border transition-all duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isWrong
                  ? "border-destructive bg-destructive/80 animate-scale-in"
                  : isLit || isRevealed
                    ? "border-primary bg-primary shadow-[var(--shadow-glow)]"
                    : "border-border bg-surface",
                isClickable && !isRevealed && "hover:bg-surface-elevated cursor-pointer",
              )}
            />
          );
        })}
      </div>

      <p className="mt-6 max-w-xs text-center text-sm text-muted-foreground">
        {phase === "watch"
          ? "Watch closely…"
          : phase === "cleared"
            ? "Nice."
            : phase === "gameover"
              ? "Out of lives."
              : `Click ${pattern.size - correctClicks.size} more square${pattern.size - correctClicks.size === 1 ? "" : "s"}.`}
      </p>
    </div>
  );
}

function ResultsDetail({
  reached,
  history,
}: {
  reached: number;
  history: number[];
}) {
  return (
    <div className="mt-2 space-y-4">
      <p className="tabular-nums">
        {reached === 0
          ? "The pattern got you early — try again."
          : `You cleared level ${reached}.`}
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
              Lv {n}
            </span>
          ))}
        </div>
      )}
</div>
  );
}
