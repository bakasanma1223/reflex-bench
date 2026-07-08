import { useCallback, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { cn } from "@/lib/utils";

const TOTAL_TARGETS = 30;
const TARGET_SIZE = 56; // px

interface Pos {
  x: number; // px, top-left of target
  y: number;
}

const randomPos = (width: number, height: number): Pos => ({
  x: Math.random() * Math.max(0, width - TARGET_SIZE),
  y: Math.random() * Math.max(0, height - TARGET_SIZE),
});

const WARMUP_TARGETS = 3;

type Phase = "calibration" | "test";

// Distance bands (px of travel from previous click point to the target center).
const BANDS = [
  { key: "near", label: "Near", short: "≤150px", max: 150 },
  { key: "mid", label: "Mid", short: "150–300px", max: 300 },
  { key: "far", label: "Far", short: ">300px", max: Infinity },
] as const;
type BandKey = (typeof BANDS)[number]["key"];
type BandStats = Record<BandKey, { hits: number; misses: number }>;
const emptyBands = (): BandStats => ({
  near: { hits: 0, misses: 0 },
  mid: { hits: 0, misses: 0 },
  far: { hits: 0, misses: 0 },
});
const bandFor = (dist: number): BandKey => {
  for (const b of BANDS) if (dist <= b.max) return b.key;
  return "far";
};

// Persistent personal bests (survives reloads).
const PB_KEY = "aim-trainer:pb";
type PB = { score: number | null; avgMs: number | null; accuracy: number | null };
const emptyPB = (): PB => ({ score: null, avgMs: null, accuracy: null });
const loadPB = (): PB => {
  if (typeof window === "undefined") return emptyPB();
  try {
    const raw = window.localStorage.getItem(PB_KEY);
    if (!raw) return emptyPB();
    const p = JSON.parse(raw) as Partial<PB>;
    return {
      score: typeof p.score === "number" ? p.score : null,
      avgMs: typeof p.avgMs === "number" ? p.avgMs : null,
      accuracy: typeof p.accuracy === "number" ? p.accuracy : null,
    };
  } catch {
    return emptyPB();
  }
};
const savePB = (pb: PB) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PB_KEY, JSON.stringify(pb));
  } catch {
    /* ignore quota / privacy-mode errors */
  }
};
type PBSnapshot = {
  prev: PB;
  improved: { score: boolean; avgMs: boolean; accuracy: boolean };
};

// Per-run history + export are handled globally by TestShell via
// src/lib/test-analytics.ts and src/components/results-analysis.tsx.


// Reaction-time timeline event. `t` is ms since the first hit (test start).
// `reaction` is ms since the previous hit (hits only).
type TimelineEvent = { t: number; type: "hit" | "miss"; reaction?: number };

export function AimTrainerTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [phase, setPhase] = useState<Phase>("calibration");
  const [warmupHits, setWarmupHits] = useState(0);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [finalMisses, setFinalMisses] = useState(0);
  const [pos, setPos] = useState<Pos>({ x: 0, y: 0 });
  const [totalMs, setTotalMs] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]); // avg ms/target per run
  const [finalBands, setFinalBands] = useState<BandStats>(emptyBands);
  const [pbSnapshot, setPbSnapshot] = useState<PBSnapshot | null>(null);
  const [finalTimeline, setFinalTimeline] = useState<TimelineEvent[]>([]);



  const arenaRef = useRef<HTMLDivElement | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const lastHitAtRef = useRef<number | null>(null);
  const phaseRef = useRef<Phase>("calibration");
  const bandsRef = useRef<BandStats>(emptyBands());
  const lastClickRef = useRef<{ x: number; y: number } | null>(null);
  const pendingBandRef = useRef<BandKey | null>(null);
  const timelineRef = useRef<TimelineEvent[]>([]);

  const spawnNext = useCallback((prev?: Pos) => {
    const arena = arenaRef.current;
    if (!arena) return;
    const { width, height } = arena.getBoundingClientRect();
    // Avoid spawning under the cursor: reroll up to 6 times if too close.
    let next = randomPos(width, height);
    if (prev) {
      for (let i = 0; i < 6; i++) {
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        if (Math.hypot(dx, dy) >= TARGET_SIZE * 1.6) break;
        next = randomPos(width, height);
      }
    }
    setPos(next);
    // Precompute the band this target belongs to (travel from last click).
    if (phaseRef.current === "test") {
      const centerX = next.x + TARGET_SIZE / 2;
      const centerY = next.y + TARGET_SIZE / 2;
      const from = lastClickRef.current ?? {
        x: (prev?.x ?? width / 2) + TARGET_SIZE / 2,
        y: (prev?.y ?? height / 2) + TARGET_SIZE / 2,
      };
      const dist = Math.hypot(centerX - from.x, centerY - from.y);
      pendingBandRef.current = bandFor(dist);
    } else {
      pendingBandRef.current = null;
    }
  }, []);

  const start = () => {
    setState("active");
    setPhase("calibration");
    phaseRef.current = "calibration";
    setWarmupHits(0);
    setHits(0);
    setMisses(0);
    setFinalMisses(0);
    setTotalMs(null);
    startedAtRef.current = null;
    bandsRef.current = emptyBands();
    setFinalBands(emptyBands());
    lastClickRef.current = null;
    pendingBandRef.current = null;
    lastHitAtRef.current = null;
    timelineRef.current = [];
    setFinalTimeline([]);
    // Delay one frame so arenaRef has a size to sample from.
    requestAnimationFrame(() => spawnNext());
  };

  const retry = () => start();

  /** Arena click that didn't land on the target. Counts as a miss during test. */
  const handleArenaMiss = (e: React.MouseEvent<HTMLDivElement>) => {
    if (phaseRef.current !== "test") return;
    if (startedAtRef.current == null) return; // before first hit — don't penalize
    setMisses((m) => m + 1);
    const band = pendingBandRef.current;
    if (band) bandsRef.current[band].misses += 1;
    // Record miss on the reaction timeline (relative to first hit).
    timelineRef.current.push({
      t: performance.now() - startedAtRef.current,
      type: "miss",
    });
    // Record where the errant click landed so the next travel band is measured
    // from the user's real cursor position, not the previous target.
    const arena = arenaRef.current;
    if (arena) {
      const rect = arena.getBoundingClientRect();
      lastClickRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
  };


  const handleHit = () => {
    // Calibration phase: 3 practice targets, no timer, no scoring.
    if (phase === "calibration") {
      const nextWarmup = warmupHits + 1;
      if (nextWarmup >= WARMUP_TARGETS) {
        setPhase("test");
        phaseRef.current = "test";
        setWarmupHits(nextWarmup);
        // Seed lastClick at the calibration target center so the first test
        // target's travel distance is measured from a real cursor position.
        lastClickRef.current = { x: pos.x + TARGET_SIZE / 2, y: pos.y + TARGET_SIZE / 2 };
        spawnNext(pos);
      } else {
        setWarmupHits(nextWarmup);
        spawnNext(pos);
      }
      return;
    }

    const now = performance.now();
    if (hits === 0) {
      startedAtRef.current = now;
    }

    // Record hit on the reaction timeline.
    const startAt = startedAtRef.current ?? now;
    const t = now - startAt;
    const reaction = lastHitAtRef.current == null ? undefined : now - lastHitAtRef.current;
    timelineRef.current.push({ t, type: "hit", reaction });
    lastHitAtRef.current = now;

    // Credit this hit to the band the current target belongs to.
    const band = pendingBandRef.current;
    if (band) bandsRef.current[band].hits += 1;
    // Landed on target → next travel distance starts from target center.
    lastClickRef.current = { x: pos.x + TARGET_SIZE / 2, y: pos.y + TARGET_SIZE / 2 };

    const nextHits = hits + 1;

    if (nextHits >= TOTAL_TARGETS) {
      const total = Math.round(performance.now() - (startedAtRef.current ?? performance.now()));
      const avg = Math.round(total / (TOTAL_TARGETS - 1)); // 29 intervals between 30 targets
      const runMisses = misses;
      const runAccuracy = Math.round((TOTAL_TARGETS / (TOTAL_TARGETS + runMisses)) * 100);
      const runScore = Math.round((TOTAL_TARGETS / (total / 1000)) * (runAccuracy / 100) * 100);

      // Compare vs stored PBs, then persist the new best on each metric.
      const prevPB = loadPB();
      const improved = {
        score: prevPB.score == null || runScore > prevPB.score,
        avgMs: prevPB.avgMs == null || avg < prevPB.avgMs,
        accuracy: prevPB.accuracy == null || runAccuracy > prevPB.accuracy,
      };
      savePB({
        score: improved.score ? runScore : prevPB.score,
        avgMs: improved.avgMs ? avg : prevPB.avgMs,
        accuracy: improved.accuracy ? runAccuracy : prevPB.accuracy,
      });
      setPbSnapshot({ prev: prevPB, improved });

      setTotalMs(total);
      setHits(nextHits);
      setFinalMisses(runMisses);
      setFinalBands({
        near: { ...bandsRef.current.near },
        mid: { ...bandsRef.current.mid },
        far: { ...bandsRef.current.far },
      });
      setFinalTimeline(timelineRef.current.slice());
      setHistory((h) => [avg, ...h].slice(0, 5));

      // (Persistent run history is handled globally by TestShell.)


      setState("results");
      return;
    }

    setHits(nextHits);
    spawnNext(pos);
  };


  const avgMs =
    totalMs != null ? Math.round(totalMs / (TOTAL_TARGETS - 1)) : null;

  // Accuracy = hits / total clicks (hits + misses during the timed portion).
  const accuracy =
    totalMs != null
      ? Math.round((TOTAL_TARGETS / (TOTAL_TARGETS + finalMisses)) * 100)
      : null;

  // Total score: accuracy-weighted targets per second, scaled ×100.
  // Rewards fast AND accurate runs. Higher is better.
  const totalScore =
    totalMs != null && avgMs != null && accuracy != null
      ? Math.round((TOTAL_TARGETS / (totalMs / 1000)) * (accuracy / 100) * 100)
      : null;

  const share = () => {
    if (totalMs == null || avgMs == null) return;
    void shareScore({
      testId: "aim-trainer",
      scoreText: `${avgMs}ms avg`,
      detail: `30 targets · ${accuracy ?? 100}% accuracy · score ${totalScore ?? 0}`,
    });

  };

  // Personal best banner fires when any tracked metric was improved this run.
  const isPersonalBest =
    pbSnapshot != null &&
    (pbSnapshot.improved.score ||
      pbSnapshot.improved.avgMs ||
      pbSnapshot.improved.accuracy);

  return (
    <TestShell
      testName="Aim Trainer"
      testId="aim-trainer"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline={`Click ${TOTAL_TARGETS} targets as fast as you can.`}
      instructions={
        <div className="space-y-3">
          <p>
            A target appears at a random spot. Click it to spawn the next one.
            The timer starts on your first click.
          </p>
          <p className="text-xs uppercase tracking-widest">
            {TOTAL_TARGETS} targets · fastest average wins
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <AimStage
          phase={phase}
          warmupHits={warmupHits}
          hits={hits}
          misses={misses}
          pos={pos}
          arenaRef={arenaRef}
          onHit={handleHit}
          onArenaMiss={handleArenaMiss}
        />
      }
      scoreLabel="Avg per target"
      scoreValue={avgMs ?? "—"}
      numericScore={avgMs}
      scoreUnit="ms"
      scoreDetail={
        <ResultsDetail
          totalMs={totalMs}
          avgMs={avgMs}
          accuracy={accuracy}
          totalScore={totalScore}
          misses={finalMisses}
          history={history}
          bands={finalBands}
          pb={pbSnapshot}
          timeline={finalTimeline}
        />
      }
      isPersonalBest={isPersonalBest}
    />
  );
}

function AimStage({
  phase,
  warmupHits,
  hits,
  misses,
  pos,
  arenaRef,
  onHit,
  onArenaMiss,
}: {
  phase: Phase;
  warmupHits: number;
  hits: number;
  misses: number;
  pos: { x: number; y: number };
  arenaRef: React.MutableRefObject<HTMLDivElement | null>;
  onHit: () => void;
  onArenaMiss: (e: React.MouseEvent<HTMLDivElement>) => void;
}) {
  const isCalibration = phase === "calibration";
  const started = hits > 0;
  const remainingWarmup = Math.max(0, WARMUP_TARGETS - warmupHits);


  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-4 px-4 py-8">
      <div className="flex items-center gap-3 text-xs uppercase tracking-[0.24em] text-muted-foreground">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full animate-pulse",
            isCalibration ? "bg-muted-foreground" : "bg-primary",
          )}
        />
        <span className={isCalibration ? "text-muted-foreground" : "text-primary"}>
          {isCalibration
            ? `Warm-up · ${remainingWarmup} to go`
            : started
              ? "Go"
              : "Click the first target to start"}
        </span>
        <span className="mx-2 h-3 w-px bg-border" />
        <span className="tabular-nums text-foreground">
          {isCalibration
            ? `${warmupHits}/${WARMUP_TARGETS}`
            : `${String(hits).padStart(2, "0")}`}
          {!isCalibration && (
            <span className="text-muted-foreground">/{TOTAL_TARGETS}</span>
          )}
        </span>
        {!isCalibration && misses > 0 && (
          <>
            <span className="mx-2 h-3 w-px bg-border" />
            <span className="tabular-nums text-muted-foreground">
              {misses} miss{misses === 1 ? "" : "es"}
            </span>
          </>
        )}
      </div>

      <div
        ref={arenaRef}
        onClick={onArenaMiss}
        className="relative w-full max-w-3xl flex-1 overflow-hidden rounded-2xl border border-border bg-surface/50"
        style={{ minHeight: 280 }}
      >

        {isCalibration && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-background/70 px-6 text-center backdrop-blur-sm">
            <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-primary">
              Calibration
            </p>
            <h3 className="font-display text-2xl font-bold tracking-tight">
              Move your mouse. Click the dot.
            </h3>
            <p className="max-w-sm text-sm text-muted-foreground">
              Three practice targets — untimed. The real test starts the moment
              you land the third click.
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              {Array.from({ length: WARMUP_TARGETS }).map((_, i) => (
                <span
                  key={i}
                  className={cn(
                    "h-2 w-6 rounded-full transition-colors",
                    i < warmupHits ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation(); // don't let this bubble up as an arena miss
            onHit();
          }}
          onKeyDown={(e) => {
            // Mouse-only: don't let Enter/Space activate the target.
            if (e.key === "Enter" || e.key === " ") e.preventDefault();
          }}
          tabIndex={-1}
          aria-label={
            isCalibration
              ? `Warm-up target ${warmupHits + 1}`
              : `Target ${hits + 1}`
          }
          className={cn(
            "absolute rounded-full transition-transform duration-75 z-20",
            isCalibration
              ? "bg-muted-foreground/80 ring-2 ring-muted-foreground/30 shadow-none"
              : "bg-primary text-primary-foreground shadow-[var(--shadow-glow)] ring-2 ring-primary/40",
            "hover:scale-105 active:scale-95",
            "focus-visible:outline-none",
            "touch-manipulation",
          )}
          style={{
            left: pos.x,
            top: pos.y,
            width: TARGET_SIZE,
            height: TARGET_SIZE,
          }}
        >
          <span className="block h-2 w-2 mx-auto rounded-full bg-primary-foreground/70" />
        </button>
      </div>
    </div>
  );
}



function ResultsDetail({
  totalMs,
  avgMs,
  accuracy,
  totalScore,
  misses,
  history,
  bands,
  pb,
  timeline,
}: {
  totalMs: number | null;
  avgMs: number | null;
  accuracy: number | null;
  totalScore: number | null;
  misses: number;
  history: number[];
  bands: BandStats;
  pb: PBSnapshot | null;
  timeline: TimelineEvent[];
}) {
  // "Improved" only lights up when there was a previous PB to beat AND this
  // run beat it. First-ever runs establish a baseline without a green badge.
  const impScore = pb != null && pb.improved.score && pb.prev.score != null;
  const impAvg = pb != null && pb.improved.avgMs && pb.prev.avgMs != null;
  const impAcc = pb != null && pb.improved.accuracy && pb.prev.accuracy != null;

  const deltaScore = impScore && totalScore != null && pb!.prev.score != null
    ? totalScore - pb!.prev.score! : null;
  const deltaAvg = impAvg && avgMs != null && pb!.prev.avgMs != null
    ? pb!.prev.avgMs! - avgMs : null; // lower is better
  const deltaAcc = impAcc && accuracy != null && pb!.prev.accuracy != null
    ? accuracy - pb!.prev.accuracy! : null;

  return (
    <div className="mt-2 space-y-4">
      {/* Stats panel: accuracy · avg reaction · total score */}
      {totalMs != null && (
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-surface/60 p-3 text-center">
          <Stat
            label="Accuracy"
            value={accuracy != null ? `${accuracy}%` : "—"}
            sub={`${misses} miss${misses === 1 ? "" : "es"}`}
            improved={impAcc}
            deltaLabel={deltaAcc != null ? `+${deltaAcc}%` : null}
            pbLabel={pb?.prev.accuracy != null ? `PB ${pb.prev.accuracy}%` : "First run"}
          />
          <Stat
            label="Avg reaction"
            value={avgMs != null ? `${avgMs}` : "—"}
            sub="ms per target"
            improved={impAvg}
            deltaLabel={deltaAvg != null ? `−${deltaAvg}ms` : null}
            pbLabel={pb?.prev.avgMs != null ? `PB ${pb.prev.avgMs}ms` : "First run"}
          />
          <Stat
            label="Total score"
            value={totalScore != null ? `${totalScore}` : "—"}
            sub="higher = better"
            improved={impScore}
            deltaLabel={deltaScore != null ? `+${deltaScore}` : null}
            pbLabel={pb?.prev.score != null ? `PB ${pb.prev.score}` : "First run"}
          />
        </div>
      )}
      {totalMs != null && (
        <div className="rounded-xl border border-border bg-surface/60 p-3">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              By distance band
            </span>
            <span className="text-[10px] text-muted-foreground">
              travel to target
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {BANDS.map((b) => {
              const s = bands[b.key];
              const attempts = s.hits + s.misses;
              const acc = attempts > 0 ? Math.round((s.hits / attempts) * 100) : null;
              return (
                <div
                  key={b.key}
                  className="flex flex-col items-center gap-1 rounded-lg border border-border/70 bg-background/40 px-2 py-2 text-center"
                >
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
                    {b.label}
                  </span>
                  <span className="text-[10px] text-muted-foreground">{b.short}</span>
                  <span className="font-display text-lg font-bold tabular-nums text-foreground">
                    {acc != null ? `${acc}%` : "—"}
                  </span>
                  <span className="text-[10px] tabular-nums text-muted-foreground">
                    {s.hits} hit{s.hits === 1 ? "" : "s"} · {s.misses} miss
                    {s.misses === 1 ? "" : "es"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {totalMs != null && timeline.length > 0 && (
        <TimelineChart timeline={timeline} totalMs={totalMs} avgMs={avgMs} />
      )}
      {totalMs != null && (
        <p className="tabular-nums text-xs text-muted-foreground">
          {TOTAL_TARGETS} targets in{" "}
          <span className="text-foreground">{(totalMs / 1000).toFixed(2)}s</span>
        </p>
      )}
      {history.length > 0 && (
        <div className="flex items-center justify-center gap-1.5">
          {history.map((ms, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              {ms}ms
            </span>
          ))}
        </div>
      )}
      {/* Recent-runs list and JSON/CSV export are rendered by TestShell
          for every test — see components/results-analysis.tsx. */}
    </div>
  );
}


function Stat({
  label,
  value,
  sub,
  improved,
  deltaLabel,
  pbLabel,
}: {
  label: string;
  value: string;
  sub: string;
  improved?: boolean;
  deltaLabel?: string | null;
  pbLabel?: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "font-display text-2xl font-bold tabular-nums",
          improved ? "text-primary" : "text-foreground",
        )}
      >
        {value}
      </span>
      <span className="text-[10px] text-muted-foreground">{sub}</span>
      {improved ? (
        <span className="mt-0.5 inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest text-primary">
          <span className="h-1 w-1 rounded-full bg-primary" />
          New best{deltaLabel ? ` · ${deltaLabel}` : ""}
        </span>
      ) : pbLabel ? (
        <span className="mt-0.5 text-[9px] uppercase tracking-widest text-muted-foreground/70">
          {pbLabel}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Reaction-time timeline. X = elapsed time in the run. For each hit we plot a
 * dot at its reaction time (ms since previous hit); dots are connected with a
 * line. Misses appear as red ticks along the baseline at the moment they
 * happened. A dashed line marks the run's average reaction time.
 */
function TimelineChart({
  timeline,
  totalMs,
  avgMs,
}: {
  timeline: TimelineEvent[];
  totalMs: number;
  avgMs: number | null;
}) {
  const width = 320;
  const height = 96;
  const padL = 28;
  const padR = 8;
  const padT = 10;
  const padB = 18;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const hits = timeline.filter((e) => e.type === "hit" && e.reaction != null) as
    Array<{ t: number; type: "hit"; reaction: number }>;
  const misses = timeline.filter((e) => e.type === "miss");

  if (hits.length === 0) return null;

  const maxT = Math.max(totalMs, 1);
  const maxR = Math.max(...hits.map((h) => h.reaction), avgMs ?? 0, 1);
  // Round the y-axis ceiling up to a nice number for readability.
  const yMax = Math.ceil(maxR / 100) * 100;

  const xOf = (t: number) => padL + (t / maxT) * innerW;
  const yOf = (r: number) => padT + (1 - r / yMax) * innerH;

  const linePath = hits
    .map((h, i) => `${i === 0 ? "M" : "L"}${xOf(h.t).toFixed(1)},${yOf(h.reaction).toFixed(1)}`)
    .join(" ");

  const avgY = avgMs != null ? yOf(avgMs) : null;

  return (
    <div className="rounded-xl border border-border bg-surface/60 p-3">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Reaction timeline
        </span>
        <span className="text-[10px] text-muted-foreground">ms per hit over time</span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label="Reaction time timeline chart"
      >
        {/* y-axis grid + labels */}
        {[0, 0.5, 1].map((f) => {
          const y = padT + f * innerH;
          const v = Math.round(yMax * (1 - f));
          return (
            <g key={f}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                className="stroke-border"
                strokeDasharray={f === 1 ? undefined : "2 3"}
                strokeWidth={f === 1 ? 1 : 0.75}
              />
              <text
                x={padL - 4}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground"
                style={{ fontSize: 9 }}
              >
                {v}
              </text>
            </g>
          );
        })}

        {/* average reaction reference line */}
        {avgY != null && (
          <g>
            <line
              x1={padL}
              x2={width - padR}
              y1={avgY}
              y2={avgY}
              className="stroke-primary/50"
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <text
              x={width - padR}
              y={avgY - 3}
              textAnchor="end"
              className="fill-primary"
              style={{ fontSize: 9 }}
            >
              avg {avgMs}ms
            </text>
          </g>
        )}

        {/* miss ticks along the baseline */}
        {misses.map((m, i) => (
          <line
            key={`m${i}`}
            x1={xOf(m.t)}
            x2={xOf(m.t)}
            y1={padT + innerH - 6}
            y2={padT + innerH + 2}
            className="stroke-destructive"
            strokeWidth={1.5}
          />
        ))}

        {/* hit line + dots */}
        <path d={linePath} fill="none" className="stroke-primary" strokeWidth={1.5} />
        {hits.map((h, i) => (
          <circle
            key={`h${i}`}
            cx={xOf(h.t)}
            cy={yOf(h.reaction)}
            r={2.25}
            className="fill-primary"
          />
        ))}

        {/* x-axis labels: 0s and total */}
        <text
          x={padL}
          y={height - 4}
          textAnchor="start"
          className="fill-muted-foreground"
          style={{ fontSize: 9 }}
        >
          0s
        </text>
        <text
          x={width - padR}
          y={height - 4}
          textAnchor="end"
          className="fill-muted-foreground"
          style={{ fontSize: 9 }}
        >
          {(totalMs / 1000).toFixed(2)}s
        </text>
      </svg>
      <div className="mt-1 flex items-center gap-3 text-[10px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-1.5 w-3 rounded-sm bg-primary" /> hits
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-0.5 bg-destructive" /> misses
        </span>
      </div>
    </div>
  );
}



