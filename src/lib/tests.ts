import {
  Zap,
  Grid3x3,
  Target,
  Hash,
  BookOpen,
  Banana,
  Eye,
  Keyboard,
  MousePointerClick,
  Palette,
  CircleDot,
  Brain,
  Calculator,
  MoveHorizontal,
  Ear,
  type LucideIcon,
} from "lucide-react";

export interface ReflexTest {
  id: string;
  name: string;
  description: string;
  icon: LucideIcon;
}

export const TESTS: ReflexTest[] = [
  {
    id: "reaction-time",
    name: "Reaction Time",
    description: "Test your visual reflexes.",
    icon: Zap,
  },
  {
    id: "sequence-memory",
    name: "Sequence Memory",
    description: "Remember an ever-growing pattern of squares.",
    icon: Grid3x3,
  },
  {
    id: "aim-trainer",
    name: "Aim Trainer",
    description: "Click 30 targets as fast as you can.",
    icon: Target,
  },
  {
    id: "number-memory",
    name: "Number Memory",
    description: "Recall the longest number you can.",
    icon: Hash,
  },
  {
    id: "verbal-memory",
    name: "Verbal Memory",
    description: "Keep as many words in short-term memory as possible.",
    icon: BookOpen,
  },
  {
    id: "chimp-test",
    name: "Chimp Test",
    description: "Are you smarter than a chimpanzee?",
    icon: Banana,
  },
  {
    id: "visual-memory",
    name: "Visual Memory",
    description: "Memorize an increasingly complex board of tiles.",
    icon: Eye,
  },
  {
    id: "typing-test",
    name: "Typing Test",
    description: "How many words per minute can you type?",
    icon: Keyboard,
  },
  {
    id: "click-speed",
    name: "Click Speed",
    description: "Click as fast as you can for 5 seconds.",
    icon: MousePointerClick,
  },
  {
    id: "stroop-test",
    name: "Stroop Test",
    description: "Name the ink color, ignore the word.",
    icon: Palette,
  },
  {
    id: "go-no-go",
    name: "Go/No-Go",
    description: "Click green circles, ignore red ones.",
    icon: CircleDot,
  },
  {
    id: "n-back",
    name: "N-Back",
    description: "Working memory. Spot the repeated position.",
    icon: Brain,
  },
  {
    id: "math-reflex",
    name: "Math Reflex",
    description: "Solve as many problems as you can in 60 seconds.",
    icon: Calculator,
  },
  {
    id: "flanker-test",
    name: "Flanker Test",
    description: "Match the middle arrow. Ignore the flankers.",
    icon: MoveHorizontal,
  },
  {
    id: "audio-reaction-time",
    name: "Audio Reaction Time",
    description: "React to sound instead of sight.",
    icon: Ear,
  },
];

export const getTest = (id: string) => TESTS.find((t) => t.id === id);
