import { toast } from "sonner";
import { getTest } from "@/lib/tests";

/**
 * Build a human-readable score summary suitable for social copy.
 * Includes the test name, the user's score with its unit, and a link
 * back to the specific test page.
 */
export function buildShareText({
  testId,
  scoreText,
  detail,
}: {
  testId: string;
  /** Formatted score with unit, e.g. "247ms" or "Level 12". */
  scoreText: string;
  /** Optional extra line, e.g. "98% accuracy · 62s". */
  detail?: string;
}): string {
  const test = getTest(testId);
  const name = test?.name ?? "ReflexBench";
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://reflexbench.app";
  const url = `${origin}/tests/${testId}`;
  const lines = [
    `I scored ${scoreText} on ${name} — ReflexBench`,
    detail,
    `Try to beat my score → ${url}`,
  ].filter(Boolean);
  return lines.join("\n");
}

/**
 * Share via the Web Share API when available (mobile), otherwise copy
 * to the clipboard and toast the user. Never throws — best-effort.
 */
export async function shareScore(opts: {
  testId: string;
  scoreText: string;
  detail?: string;
}) {
  const text = buildShareText(opts);
  const test = getTest(opts.testId);
  const title = test ? `${test.name} — ReflexBench` : "ReflexBench";

  try {
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      await navigator.share({ title, text });
      return;
    }
  } catch {
    // User cancelled or share failed — fall through to clipboard.
  }

  try {
    await navigator.clipboard?.writeText(text);
    toast.success("Score copied to clipboard");
  } catch {
    toast.error("Couldn't copy — long-press to select and copy manually.");
  }
}
