import { Moon, Sun, Settings, Keyboard, Sparkles } from "lucide-react";
import { IconButton } from "./ui/IconButton";
import { Theme } from "../types";

interface AppHeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
}

export function AppHeader({
  theme,
  onToggleTheme,
  onOpenSettings,
  onOpenShortcuts,
}: AppHeaderProps) {
  return (
    <header className="flex h-11 sm:h-14 items-center justify-between border-b border-border bg-background px-3 sm:px-4 lg:px-6">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-md bg-foreground text-background">
          <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </div>
        <div className="flex items-baseline gap-1 sm:gap-1.5">
          <span className="font-semibold text-xs sm:text-sm tracking-tight text-foreground">Notes</span>
          <span className="text-[10px] sm:text-xs text-muted-foreground font-medium">Summarizer</span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <IconButton
          onClick={onToggleTheme}
          title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </IconButton>
        <IconButton onClick={onOpenShortcuts} title="Keyboard shortcuts">
          <Keyboard className="h-4 w-4" />
        </IconButton>
        <IconButton onClick={onOpenSettings} title="Settings">
          <Settings className="h-4 w-4" />
        </IconButton>
      </div>
    </header>
  );
}
