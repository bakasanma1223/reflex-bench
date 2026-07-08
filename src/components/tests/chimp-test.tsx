import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { nextGridIndex } from "@/lib/grid-keyboard-nav";

const START_COUNT = 4;
// 6×5 grid = 30 cells. Fits comfortably on a 375-wide phone with 44px+
// tiles while still supporting deep levels (the human record is ~20).
const COLS = 6;
const ROWS = 5;
const CELLS = COLS * ROWS;

type Phase = "peek" | "hidden" | "success";

interface Tile {
  n: number; // 1..count
  cell: number; // 0..CELLS-1
}

const pickCells = (n: number): number[] => {
  const pool = Array.from({ length: CELLS }, (_, i) => i);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
};

const buildTiles = (count: number): Tile[] =>
  pickCells(count).map((cell, i) => ({ n: i + 1, cell }));

export function ChimpTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [count, setCount] = useState(START_COUNT);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [phase, setPhase] = useState<Phase>("peek");
  const [next, setNext] = useState(1);
  const [remaining, setRemaining] = useState<Set<number>>(new Set());
  const [wrongTile, setWrongTile] = useState<number | null>(null);
  const [reached, setReached] = useState(0);
  const [history, setHistory] = useState<number[]>([]);

  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = null;
  };
  useEffect(() => () => clearTimers(), []);

  const beginRound = useCallback((c: number) => {
    clearTimers();
    const t = buildTiles(c);
    setTiles(t);
    setRemaining(new Set(t.map((x) => x.n)));
    setPhase("peek");
    setNext(1);
    setWrongTile(null);
  }, []);

  const start = () => {
    setCount(START_COUNT);
    setState("active");
    beginRound(START_COUNT);
  };

  const retry = () => start();

  const handleTileClick = (t: Tile) => {
    if (phase === "success" || wrongTile != null) return;

    if (t.n !== next) {
      // Wrong click → game over. Reveal all numbers for a beat, then results.
      setWrongTile(t.n);
      setPhase("peek");
      const roundReached = count - 1; // last fully completed round
      setReached(roundReached);
      setHistory((h) => [roundReached, ...h].slice(0, 5));
      advanceTimerRef.current = setTimeout(() => {
        setState("results");
      }, 900);
      return;
    }

    // Correct click. First click of the round hides all numbers.
    if (next === 1) setPhase("hidden");

    const nextRemaining = new Set(remaining);
    nextRemaining.delete(t.n);
    setRemaining(nextRemaining);

    if (t.n === count) {
      // Round complete.
      setPhase("success");
      if (count >= CELLS) {
        // Board is fully solved at max capacity — declare a max-out win
        // rather than trying to render a (count+1)-tile round that can't fit.
        setReached(CELLS);
        setHistory((h) => [CELLS, ...h].slice(0, 5));
        advanceTimerRef.current = setTimeout(() => {
          setState("results");
        }, 700);
        return;
      }
      advanceTimerRef.current = setTimeout(() => {
        const c = count + 1;
        setCount(c);
        beginRound(c);
      }, 550);
    } else {
      setNext(t.n + 1);
    }
  };

  const share = () =>
    void shareScore({
      testId: "chimp-test",
      scoreText: `${reached} tiles`,
    });

  const displayLevel = state === "active" ? count : reached;
  const isPersonalBest =
    history.length > 1 && reached > 0 && reached === Math.max(...history);

  return (
    <TestShell
      testName="Chimp Test"
      testId="chimp-test"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Are you smarter than a chimpanzee?"
      instructions={
        <div className="space-y-3">
          <p>
            Numbered tiles appear at random spots. Click them in order, from
            <span className="text-primary"> 1</span> to{" "}
            <span className="text-primary">N</span>.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Numbers hide after your first click · one wrong click ends the run
          </p>
          <p className="text-xs uppercase tracking-widest text-primary/80">
            Keyboard: arrow keys to move · Enter or Space to select
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <ChimpStage
          tiles={tiles}
          phase={phase}
          next={next}
          count={displayLevel}
          wrongTile={wrongTile}
          remaining={remaining}
          onTile={handleTileClick}
        />
      }
      scoreLabel="Level reached"
      scoreValue={reached}
      numericScore={reached > 0 ? reached : null}
      scoreUnit={reached === 1 ? "tile" : "tiles"}
      scoreDetail={<ResultsDetail reached={reached} history={history} />}
      isPersonalBest={isPersonalBest}
    />
  );
}

function ChimpStage({
  tiles,
  phase,
  next,
  count,
  wrongTile,
  remaining,
  onTile,
}: {
  tiles: Tile[];
  phase: Phase;
  next: number;
  count: number;
  wrongTile: number | null;
  remaining: Set<number>;
  onTile: (t: Tile) => void;
}) {
  const [focused, setFocused] = useState<number>(0);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Which grid cells are focusable in the current phase.
  const isFocusable = (cell: number) => {
    const tile = tiles.find((t) => t.cell === cell);
    if (!tile) return false;
    if (phase === "peek") return true;
    return remaining.has(tile.n);
  };

  // Keep focused cell valid across phase transitions / cleared tiles.
  useEffect(() => {
    if (isFocusable(focused)) return;
    for (let i = 0; i < CELLS; i++) {
      if (isFocusable(i)) {
        setFocused(i);
        return;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, remaining, tiles]);

  const moveFocus = (i: number) => {
    setFocused(i);
    btnRefs.current[i]?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, i: number) => {
    const target = nextGridIndex(e.key, {
      rows: ROWS,
      cols: COLS,
      index: i,
      ctrlKey: e.ctrlKey,
      isEnabled: isFocusable,
    });
    if (target != null) {
      e.preventDefault();
      moveFocus(target);
    }
  };

  return (
    <div className="flex w-full max-w-4xl flex-col items-center px-4">
      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full transition-colors",
            phase === "peek"
              ? "bg-primary animate-pulse"
              : phase === "hidden"
                ? "bg-primary"
                : "bg-record",
          )}
        />
        <span className={phase === "success" ? "text-record" : "text-primary"}>
          {phase === "peek"
            ? next === 1
              ? "Memorize positions"
              : "Continue"
            : phase === "hidden"
              ? "From memory"
              : "Cleared"}
        </span>
        <span className="mx-2 h-3 w-px bg-border" />
        <span className="tabular-nums text-muted-foreground">
          Level <span className="text-foreground">{count}</span>
        </span>
        <span className="mx-2 h-3 w-px bg-border" />
        <span className="tabular-nums text-muted-foreground">
          Next{" "}
          <span className="text-foreground">
            {phase === "success" ? "—" : next}
          </span>
        </span>
      </div>

      <div
        role="grid"
        aria-label="Chimp test tiles"
        className="mt-8 grid w-full max-w-3xl gap-1.5 md:gap-2"
        style={{
          gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
          aspectRatio: `${COLS} / ${ROWS}`,
        }}
      >
        {Array.from({ length: CELLS }).map((_, cell) => {
          const tile = tiles.find((t) => t.cell === cell);
          if (!tile) return <div key={cell} aria-hidden />;
          const isRemaining = remaining.has(tile.n);
          if (!isRemaining && phase !== "peek") {
            // Cleared tile — leave empty slot
            return <div key={cell} aria-hidden />;
          }
          const showNumber = phase === "peek";
          const isWrong = wrongTile === tile.n;
          return (
            <button
              key={cell}
              ref={(el) => {
                btnRefs.current[cell] = el;
              }}
              onClick={() => onTile(tile)}
              onFocus={() => setFocused(cell)}
              onKeyDown={(e) => onKeyDown(e, cell)}
              tabIndex={focused === cell ? 0 : -1}
              disabled={phase === "success" || wrongTile != null}
              aria-label={`Tile ${tile.n}`}
              className={cn(
                "flex aspect-square items-center justify-center rounded-md border font-display text-2xl font-bold tabular-nums transition-all duration-100 md:text-3xl touch-manipulation",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isWrong
                  ? "border-destructive bg-destructive/80 text-primary-foreground"
                  : showNumber
                    ? "border-primary/40 bg-surface text-foreground hover:bg-surface-elevated"
                    : "border-border bg-foreground text-foreground hover:bg-foreground/90",
              )}
            >
              {showNumber ? tile.n : ""}
            </button>
          );
        })}
      </div>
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
        {reached >= CELLS
          ? `Maxed out the board! You cleared all ${CELLS} tiles.`
          : reached < START_COUNT
            ? `Chimps average around 5. Give it another go.`
            : `You cleared a ${reached}-tile board.`}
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
