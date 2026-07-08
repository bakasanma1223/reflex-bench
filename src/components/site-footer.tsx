import { useChrome } from "@/components/chrome-context";

export function SiteFooter() {
  const { immersive } = useChrome();
  if (immersive) return null;

  return (
    <footer className="mt-24 border-t border-border/60">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 py-8 text-sm text-muted-foreground md:flex-row">
        <p>© {new Date().getFullYear()} ReflexBench. Measure. Repeat. Beat it.</p>
        <div className="flex items-center gap-6">
          <a href="#" className="transition-colors hover:text-foreground">Privacy</a>
          <a href="#" className="transition-colors hover:text-foreground">Terms</a>
          <a href="#" className="transition-colors hover:text-foreground">Contact</a>
        </div>
      </div>
    </footer>
  );
}
