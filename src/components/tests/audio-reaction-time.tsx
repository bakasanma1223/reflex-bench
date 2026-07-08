import { useCallback, useEffect, useRef, useState } from "react";
import { TestShell, type TestState } from "@/components/test-shell";
import { shareScore } from "@/lib/share";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Ear } from "lucide-react";

type Phase = "waiting" | "ready" | "tooSoon";

const MIN_DELAY_MS = 2000;
const MAX_DELAY_MS = 5000;
const TONE_FREQUENCY = 880; // A5 — clear, audible, non-jarring
const TONE_DURATION_MS = 100;

// Lazily reused across rounds so we don't create a new AudioContext each time.
let sharedAudioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor: typeof AudioContext | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) sharedAudioCtx = new Ctor();
  return sharedAudioCtx;
}

/**
 * Play a short beep and invoke `onStart` at the exact audio-context time
 * playback begins. Using ctx.currentTime + a small lookahead lets us pair
 * the timer start with the scheduled playback start so reaction time is
 * measured against sound onset, not our JS call.
 */
function playBeep(onStart: () => void): void {
  const ctx = getAudioCtx();
  if (!ctx) {
    onStart();
    return;
  }
  // Some browsers start the ctx in "suspended" state until a user gesture.
  // Instructions → Start is a user gesture, so resume is safe here.
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.value = TONE_FREQUENCY;
  // Soft attack/release envelope to avoid clicks.
  const now = ctx.currentTime + 0.02; // ~20ms lookahead
  const durSec = TONE_DURATION_MS / 1000;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.2, now + 0.01);
  gain.gain.setValueAtTime(0.2, now + durSec - 0.02);
  gain.gain.linearRampToValueAtTime(0, now + durSec);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durSec + 0.02);
  // Mark timer start at the scheduled onset (converted from ctx.currentTime
  // reference frame back into performance.now() via the delay from "now").
  const msUntilOnset = Math.max(0, (now - ctx.currentTime) * 1000);
  window.setTimeout(onStart, msUntilOnset);
}

export function AudioReactionTimeTest() {
  const [state, setState] = useState<TestState>("instructions");
  const [phase, setPhase] = useState<Phase>("waiting");
  const [lastMs, setLastMs] = useState<number | null>(null);
  const [history, setHistory] = useState<number[]>([]);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const beginRound = useCallback(() => {
    clearTimer();
    setPhase("waiting");
    startedAtRef.current = null;
    const delay =
      MIN_DELAY_MS + Math.random() * (MAX_DELAY_MS - MIN_DELAY_MS);
    timerRef.current = setTimeout(() => {
      playBeep(() => {
        startedAtRef.current = performance.now();
        setPhase("ready");
      });
    }, delay);
  }, []);

  useEffect(() => () => clearTimer(), []);

  const start = () => {
    // Prime the audio context inside the user-gesture handler so autoplay
    // policies allow the later tone.
    getAudioCtx();
    setState("active");
    beginRound();
  };

  const retry = () => {
    setState("active");
    beginRound();
  };

  const handlePanelClick = () => {
    if (phase === "waiting") {
      clearTimer();
      setPhase("tooSoon");
      return;
    }
    if (phase === "ready" && startedAtRef.current != null) {
      const ms = Math.round(performance.now() - startedAtRef.current);
      setLastMs(ms);
      setHistory((h) => [ms, ...h].slice(0, 5));
      setState("results");
    }
  };

  const share = () => {
    if (lastMs == null) return;
    void shareScore({
      testId: "audio-reaction-time",
      scoreText: `${lastMs}ms`,
    });
  };

  const avgLast5 =
    history.length > 0
      ? Math.round(history.reduce((s, n) => s + n, 0) / history.length)
      : null;

  const isPersonalBest =
    lastMs != null && history.length > 1 && lastMs === Math.min(...history);

  return (
    <TestShell
      testName="Audio Reaction Time"
      testId="audio-reaction-time"
      state={state}
      onStart={start}
      onRetry={retry}
      onShare={share}
      tagline="Click as soon as you hear the tone."
      instructions={
        <div className="space-y-3">
          <p>
            No visual cue — you can even close your eyes. A short tone will
            play after a random <span className="text-foreground">2–5s</span>{" "}
            delay. Click as soon as you hear it.
          </p>
          <p className="text-xs uppercase tracking-widest">
            Click too early and the round restarts. Make sure your sound is on.
          </p>
        </div>
      }
      startLabel="Start test"
      active={
        <AudioReactionPanel
          phase={phase}
          onClick={handlePanelClick}
          onRetry={retry}
        />
      }
      scoreLabel="Reaction time"
      scoreValue={lastMs ?? "—"}
      numericScore={lastMs}
      scoreUnit="ms"
      scoreDetail={
        <ResultsDetail history={history} avg={avgLast5} lastMs={lastMs} />
      }
      isPersonalBest={isPersonalBest}
    />
  );
}

function AudioReactionPanel({
  phase,
  onClick,
  onRetry,
}: {
  phase: Phase;
  onClick: () => void;
  onRetry: () => void;
}) {
  if (phase === "tooSoon") {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-destructive/15 px-6 text-center">
        <p className="font-display text-6xl font-bold tracking-tight text-destructive md:text-7xl">
          Too soon!
        </p>
        <p className="mt-4 max-w-md text-muted-foreground">
          You clicked before the tone played. Try again.
        </p>
        <Button size="lg" className="mt-10 h-12 px-8" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  const isReady = phase === "ready";
  return (
    <button
      onClick={onClick}
      aria-label={isReady ? "Click now" : "Listening for tone"}
      className={cn(
        "flex h-full w-full flex-col items-center justify-center text-center transition-colors duration-75",
        isReady
          ? "bg-primary text-primary-foreground"
          : "bg-surface text-foreground",
      )}
    >
      <Ear
        className={cn(
          "h-16 w-16",
          isReady ? "opacity-90" : "text-muted-foreground",
          !isReady && "animate-pulse",
        )}
        strokeWidth={1.5}
      />
      <p className="mt-6 font-display text-4xl font-bold tracking-tight md:text-6xl">
        {isReady ? "Click!" : "Listening…"}
      </p>
      <p className="mt-3 text-sm uppercase tracking-[0.2em] opacity-70">
        {isReady ? "Now" : "Wait for the tone"}
      </p>
    </button>
  );
}

function ResultsDetail({
  history,
  avg,
  lastMs,
}: {
  history: number[];
  avg: number | null;
  lastMs: number | null;
}) {
  return (
    <div className="mt-2 space-y-4">
      {history.length > 1 && avg != null && (
        <p className="tabular-nums">
          Avg of last {history.length}:{" "}
          <span className="text-foreground">{avg}ms</span>
        </p>
      )}
      {history.length > 0 && (
        <div className="flex items-center justify-center gap-1.5">
          {history.map((ms, i) => (
            <span
              key={i}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] tabular-nums",
                ms === lastMs && i === 0
                  ? "border-primary/40 bg-primary/10 text-primary"
                  : "border-border bg-surface text-muted-foreground",
              )}
            >
              {ms}ms
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
