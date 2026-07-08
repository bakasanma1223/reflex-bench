import { Moon, Sun } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useTheme } from "@/hooks/use-theme";

/**
 * Explicit Dark/Light toggle. Independent of the accent picker: flipping
 * to Light and back returns to whichever dark accent (cyan/amber/…) was
 * last active.
 */
export function ThemeModeToggle() {
  const { mode, toggleMode } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const isLight = mode === "light";
  const label = isLight ? "Switch to dark mode" : "Switch to light mode";
  const Icon = isLight ? Moon : Sun;

  return (
    <button
      type="button"
      onClick={toggleMode}
      aria-label={label}
      aria-pressed={isLight}
      title={label}
      className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-muted-foreground transition-colors hover:bg-surface-elevated hover:text-foreground"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={mode}
          initial={prefersReducedMotion ? false : { opacity: 0, rotate: -45, scale: 0.7 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, rotate: 45, scale: 0.7 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="flex"
        >
          <Icon className="h-4 w-4" strokeWidth={2} />
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
