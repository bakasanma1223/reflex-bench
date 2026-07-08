import { Palette, Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme, LIGHT_THEME } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

/**
 * Accent theme picker. Swaps `--primary` + ring + canvas tint.
 * "Light" is excluded here — it lives on the ThemeModeToggle button.
 */
export function ThemePicker() {
  const { theme, setTheme, themes } = useTheme();
  const accentThemes = themes.filter((t) => t.id !== LIGHT_THEME);
  const active =
    accentThemes.find((t) => t.id === theme) ?? accentThemes[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Change accent color"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface transition-colors hover:bg-surface-elevated"
        >
          <span className="relative flex items-center justify-center">
            <Palette className="h-4 w-4 text-muted-foreground" />
            <span
              aria-hidden
              className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full ring-2 ring-surface"
              style={{ backgroundColor: active.swatch }}
            />
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
          Accent color
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {accentThemes.map((t) => {
          const selected = t.id === theme;
          return (
            <DropdownMenuItem
              key={t.id}
              onClick={() => setTheme(t.id)}
              className="cursor-pointer"
            >
              <span
                aria-hidden
                className="h-4 w-4 rounded-full ring-1 ring-border"
                style={{ backgroundColor: t.swatch }}
              />
              <span className={cn(selected && "font-medium")}>{t.label}</span>
              {selected && (
                <Check className="ml-auto h-3.5 w-3.5 text-primary" />
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
