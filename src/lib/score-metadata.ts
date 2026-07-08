// Per-test scoring metadata: unit, direction, and display formatting.
// Used to save scores, rank leaderboards, and format history rows.

/** Optional per-test row context passed to the formatter. */
export interface ScoreFormatExtras {
  n_level?: number | null;
}

export interface ScoreMeta {
  unit: string;
  higherIsBetter: boolean;
  format: (score: number, extras?: ScoreFormatExtras) => string;
}

const int = (s: number) => `${Math.round(s)}`;
const oneDecimal = (s: number) => s.toFixed(1);

export const SCORE_META: Record<string, ScoreMeta> = {
  "reaction-time": {
    unit: "ms",
    higherIsBetter: false,
    format: (s) => `${int(s)} ms`,
  },
  "sequence-memory": {
    unit: "level",
    higherIsBetter: true,
    format: (s) => `Level ${int(s)}`,
  },
  "aim-trainer": {
    unit: "ms",
    higherIsBetter: false,
    format: (s) => `${int(s)} ms/target`,
  },
  "number-memory": {
    unit: "digits",
    higherIsBetter: true,
    format: (s) => `${int(s)} digits`,
  },
  "verbal-memory": {
    unit: "words",
    higherIsBetter: true,
    format: (s) => `${int(s)} words`,
  },
  "chimp-test": {
    unit: "tiles",
    higherIsBetter: true,
    format: (s) => `${int(s)} tiles`,
  },
  "visual-memory": {
    unit: "level",
    higherIsBetter: true,
    format: (s) => `Level ${int(s)}`,
  },
  "typing-test": {
    unit: "wpm",
    higherIsBetter: true,
    format: (s) => `${oneDecimal(s)} wpm`,
  },
  "click-speed": {
    unit: "CPS",
    higherIsBetter: true,
    format: (s) => `${oneDecimal(s)} CPS`,
  },
  "stroop-test": {
    unit: "ms",
    higherIsBetter: false,
    format: (s) => `${int(s)} ms`,
  },
  "go-no-go": {
    unit: "%",
    higherIsBetter: true,
    format: (s) => `${int(s)}%`,
  },
  "n-back": {
    unit: "%",
    higherIsBetter: true,
    format: (s, extras) =>
      extras?.n_level
        ? `${extras.n_level}-back · ${int(s)}%`
        : `${int(s)}%`,
  },
  "math-reflex": {
    unit: "solved",
    higherIsBetter: true,
    format: (s) => `${int(s)} solved`,
  },
  "flanker-test": {
    unit: "ms",
    higherIsBetter: false,
    format: (s) => `${int(s)} ms`,
  },
  "audio-reaction-time": {
    unit: "ms",
    higherIsBetter: false,
    format: (s) => `${int(s)} ms`,
  },
};

export const getScoreMeta = (testId: string): ScoreMeta | undefined =>
  SCORE_META[testId];
