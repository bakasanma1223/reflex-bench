import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Activity, LogOut, User } from "lucide-react";
import { useChrome } from "@/components/chrome-context";
import { useAuth } from "@/hooks/use-auth";
import { ThemePicker } from "@/components/theme-picker";
import { ThemeModeToggle } from "@/components/theme-mode-toggle";

export function SiteHeader() {
  const { immersive } = useChrome();
  const { isAuthenticated, user, openAuth, signOut } = useAuth();
  if (immersive) return null;

  const displayName =
    (user?.user_metadata?.username as string | undefined) ||
    (user?.user_metadata?.full_name as string | undefined) ||
    user?.email?.split("@")[0] ||
    "Account";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="group flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground transition-transform group-hover:scale-105">
            <Activity className="h-4 w-4" strokeWidth={2.5} />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">
            Reflex<span className="text-primary">Bench</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
          <Link
            to="/"
            className="transition-colors hover:text-foreground [&.active]:text-foreground"
          >
            Tests
          </Link>
          {isAuthenticated && (
            <Link
              to="/profile"
              className="transition-colors hover:text-foreground [&.active]:text-foreground"
            >
              Profile
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeModeToggle />
          <ThemePicker />
          {isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-9 items-center gap-2 rounded-full border border-border bg-surface px-2 pr-3 text-sm font-medium transition-colors hover:bg-surface-elevated"
                  aria-label="Account menu"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[11px] font-bold uppercase text-primary-foreground">
                    {initial}
                  </span>
                  <span className="max-w-[8rem] truncate">{displayName}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate text-xs text-muted-foreground">
                  {user?.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/profile" className="cursor-pointer">
                    <User className="h-4 w-4" /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => void signOut()}
                  className="cursor-pointer"
                >
                  <LogOut className="h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" variant="secondary" onClick={openAuth}>
              Log in
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
