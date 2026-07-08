import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Share2, ArrowLeft, Trophy, LogIn } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useChrome } from "@/components/chrome-context";
import { useAuth } from "@/hooks/use-auth";
import { saveScore, fetchUserBestScore, type ScoreExtras } from "@/lib/scores";
import { getScoreMeta } from "@/lib/score-metadata";
import { Leaderboard } from "@/components/leaderboard";
import { ResultsAnalysis } from "@/components/results-analysis";
import { appendRun, loadRuns, type RunRecord } from "@/lib/test-analytics";
import { logEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";

export type TestState = "instructions" | "active" | "results";

interface TestShellProps {
  testName: string;
  /** Test ID used for saving scores and looking up the leaderboard. */
  testId?: string;
  state: TestState;
  onStart?: () => void;
  onRetry?: () => void;
  onShare?: () => void;

  // Instructions state
  tagline?: string;
  instructions?: ReactNode;
  startLabel?: string;

  // Active state — full-bleed canvas
  active?: ReactNode;

  // Results state
  scoreLabel?: string;
  scoreValue?: ReactNode;
  /** Numeric score to persist. Omit or pass null to skip saving (e.g. game-over with score 0). */
  numericScore?: number | null;
  /** Optional per-test metadata persisted alongside the score (e.g. n_level). */
  scoreExtras?: ScoreExtras;
  scoreUnit?: string;
  scoreDetail?: ReactNode;
  isPersonalBest?: boolean;
}

/**
 * The 3-state shell every test plugs into.
 *
 *   instructions → active → results → (retry) → active
 *
 * During `active`, site chrome (header/footer) is hidden and the test owns
 * the viewport — no visual noise, one primary action at a time.
 */
export function TestShell({
  testName,
  testId,
  state,
  onStart,
  onRetry,
  onShare,
  tagline,
  instructions,
  startLabel = "Start test",
  active,
  scoreLabel = "Score",
  scoreValue,
  numericScore,
  scoreExtras,
  scoreUnit,
  scoreDetail,
  isPersonalBest = false,
}: TestShellProps) {
  const { setImmersive } = useChrome();
  const { isAuthenticated, user, openAuth } = useAuth();
  const queryClient = useQueryClient();
  const prefersReducedMotion = useReducedMotion();
  // Tracks whether the current results row has been persisted to the DB
  // (as opposed to only cached in localStorage anonymously). Lets us
  // re-save if the user signs in on the results screen.
  const persistedRef = useRef(false);
  const savedForRef = useRef<string | null>(null);
  const lastStateRef = useRef<TestState>(state);
  const completedRef = useRef(false);
  // DB-derived personal-best flag for signed-in users. Overrides the
  // session-based `isPersonalBest` prop once resolved. `null` = not
  // resolved yet (fall back to the prop).
  const [pbOverride, setPbOverride] = useState<boolean | null>(null);
  // On-device run history for this test — shown in the results panel and
  // available for JSON/CSV export. Kept in state so the UI updates the
  // moment a new run is appended.
  const [runs, setRuns] = useState<RunRecord[]>([]);

  // Load persisted runs whenever the test id changes.
  useEffect(() => {
    if (!testId) {
      setRuns([]);
      return;
    }
    setRuns(loadRuns(testId));
  }, [testId]);

  // Guard so we only append a given (testId, numericScore) once per results
  // screen — prevents duplicate rows if effects re-run.
  const appendedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (state !== "results" || !testId) return;
    if (numericScore == null || !Number.isFinite(numericScore)) return;
    const key = `${testId}:${numericScore}`;
    if (appendedForRef.current === key) return;
    appendedForRef.current = key;
    const meta = getScoreMeta(testId);
    const record: RunRecord = {
      at: new Date().toISOString(),
      score: numericScore,
      unit: meta?.unit,
      higherIsBetter: meta?.higherIsBetter ?? true,
      formatted: meta?.format(numericScore, scoreExtras),
      extras: scoreExtras,
    };
    setRuns(appendRun(testId, record));
  }, [state, testId, numericScore, scoreExtras]);

  // Reset the append guard when leaving the results screen.
  useEffect(() => {
    if (state !== "results") appendedForRef.current = null;
  }, [state]);


  useEffect(() => {
    setImmersive(state === "active");
    return () => setImmersive(false);
  }, [state, setImmersive]);

  // Reset the "already saved" guard when leaving the results screen so
  // "Try again" -> new results triggers another save.
  useEffect(() => {
    if (state !== "results") {
      savedForRef.current = null;
      persistedRef.current = false;
      setPbOverride(null);
    }
  }, [state]);

  // Funnel event tracking — best-effort, never blocks UI.
  useEffect(() => {
    if (!testId) return;
    const prev = lastStateRef.current;
    if (prev !== "active" && state === "active") {
      completedRef.current = false;
      void logEvent(testId, "test_started");
    } else if (prev === "active" && state === "results") {
      completedRef.current = true;
      void logEvent(testId, "test_completed");
    }
    lastStateRef.current = state;
  }, [state, testId]);

  // Fire test_abandoned if the shell unmounts (navigate away) or the tab
  // is hidden while still in the active state.
  useEffect(() => {
    if (!testId || state !== "active") return;
    const abandon = () => {
      if (completedRef.current) return;
      completedRef.current = true; // guard against double-fire
      void logEvent(testId, "test_abandoned");
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") abandon();
    };
    window.addEventListener("pagehide", abandon);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", abandon);
      document.removeEventListener("visibilitychange", onVisibility);
      // On unmount while still active (e.g. router navigation away) → abandon.
      if (!completedRef.current) {
        completedRef.current = true;
        void logEvent(testId, "test_abandoned");
      }
    };
  }, [state, testId]);

  // On entering results: (1) fetch the user's PRIOR best from the DB so we
  // can compute "new personal best" against real history (not just this
  // session), then (2) save the new score. Order matters — if we saved
  // first the fetch would race and could see the row we just inserted.
  useEffect(() => {
    if (state !== "results" || !testId) return;
    if (numericScore == null || !Number.isFinite(numericScore)) return;
    if (persistedRef.current) return; // already written to DB — don't duplicate
    const key = `${testId}:${numericScore}`;
    if (savedForRef.current === `${key}:${isAuthenticated}`) return;
    savedForRef.current = `${key}:${isAuthenticated}`;

    void (async () => {
      const userId = user?.id ?? null;
      if (userId) {
        const meta = getScoreMeta(testId);
        const prevBest = await fetchUserBestScore(testId, userId);
        if (meta) {
          const isPB =
            prevBest == null ||
            (meta.higherIsBetter
              ? numericScore > prevBest
              : numericScore < prevBest);
          setPbOverride(isPB);
        }
      }
      const saved = await saveScore(testId, numericScore, scoreExtras);
      if (saved) {
        persistedRef.current = true;
        void queryClient.invalidateQueries({ queryKey: ["leaderboard", testId] });
        void queryClient.invalidateQueries({ queryKey: ["user-scores"] });
        void queryClient.invalidateQueries({ queryKey: ["cognitive-profile"] });
      }
    })();
  }, [state, testId, numericScore, scoreExtras, queryClient, isAuthenticated, user?.id]);

  if (state === "active") {
    return (
      <div className="fixed inset-0 z-50 bg-background">
        <div className="absolute right-6 top-6 z-10 text-xs uppercase tracking-widest text-muted-foreground">
          {testName}
        </div>
        <motion.div
          key="active"
          initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="flex h-full w-full items-center justify-center"
        >
          {active}
        </motion.div>
      </div>
    );
  }

  const transition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.18, ease: "easeOut" as const };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-3xl flex-col px-6 py-16">
      <Link
        to="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All tests
      </Link>

      <AnimatePresence mode="wait" initial={false}>
        {state === "instructions" && (
          <motion.div
            key="instructions"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={transition}
            className="mt-16 flex flex-1 flex-col items-center justify-center text-center"
          >
            <h1 className="font-display text-5xl font-bold tracking-tight md:text-6xl">
              {testName}
            </h1>
            {tagline && (
              <p className="mt-4 max-w-lg text-lg text-muted-foreground">{tagline}</p>
            )}
            {instructions && (
              <div className="mt-10 max-w-md text-sm leading-relaxed text-muted-foreground">
                {instructions}
              </div>
            )}
            <Button size="lg" className="mt-12 h-12 px-8 text-base" onClick={onStart}>
              {startLabel}
            </Button>
          </motion.div>
        )}

        {state === "results" && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={transition}
            className="mt-16 flex flex-1 flex-col items-center justify-center"
          >
            <ResultCard
              label={scoreLabel}
              value={scoreValue}
              unit={scoreUnit}
              detail={scoreDetail}
              isPersonalBest={pbOverride ?? isPersonalBest}
            />
            <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
              <Button size="lg" className="h-12 px-6" onClick={onRetry}>
                <RotateCcw className="h-4 w-4" /> Try again
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="h-12 px-6"
                onClick={onShare}
              >
                <Share2 className="h-4 w-4" /> Share score
              </Button>
            </div>

            {testId && !isAuthenticated && numericScore != null && (
              <div className="mt-6 flex items-center gap-3 rounded-full border border-primary/30 bg-primary/5 px-4 py-2 text-sm">
                <LogIn className="h-4 w-4 text-primary" />
                <span className="text-muted-foreground">
                  Sign in to save your scores.
                </span>
                <button
                  type="button"
                  onClick={openAuth}
                  className="font-medium text-primary hover:underline"
                >
                  Sign in
                </button>
              </div>
            )}


            {testId && runs.length > 0 && (
              <ResultsAnalysis testId={testId} runs={runs} />
            )}

            {testId && <Leaderboard testId={testId} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ResultCardProps {
  label: string;
  value: ReactNode;
  unit?: string;
  detail?: ReactNode;
  isPersonalBest?: boolean;
}

/** Shared result card. Reused across all 8 tests for a consistent finish. */
export function ResultCard({
  label,
  value,
  unit,
  detail,
  isPersonalBest,
}: ResultCardProps) {
  return (
    <div
      className={cn(
        "relative w-full max-w-md rounded-2xl border bg-surface p-10 text-center",
        isPersonalBest
          ? "border-record/40 shadow-[var(--shadow-record)]"
          : "border-border",
      )}
    >
      {isPersonalBest && (
        <div className="absolute -top-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-record px-3 py-1 text-xs font-semibold uppercase tracking-widest text-record-foreground">
          <Trophy className="h-3 w-3" strokeWidth={2.5} /> New personal best
        </div>
      )}
      <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
        {label}
      </p>
      <div
        className={cn(
          "score-readout mt-4",
          isPersonalBest ? "text-record" : "text-foreground",
        )}
      >
        {value}
        {unit && (
          <span className="ml-1 text-2xl font-medium text-muted-foreground">
            {unit}
          </span>
        )}
      </div>
      {detail && (
        <p className="mt-4 text-sm text-muted-foreground">{detail}</p>
      )}
    </div>
  );
}
