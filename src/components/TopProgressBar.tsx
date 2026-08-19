import React, { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

interface TopProgressBarProps {
  isLoading: boolean;
  message?: string;
}

export const TopProgressBar: React.FC<TopProgressBarProps> = ({
  isLoading,
  message = "Analyzing notes with AI...",
}) => {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    let progressInterval: NodeJS.Timeout;

    if (isLoading) {
      setVisible(true);
      setProgress(15);

      // Simulate incremental progression while waiting
      progressInterval = setInterval(() => {
        setProgress((prev) => {
          if (prev < 45) return prev + Math.floor(Math.random() * 12 + 6);
          if (prev < 75) return prev + Math.floor(Math.random() * 6 + 3);
          if (prev < 90) return prev + Math.floor(Math.random() * 3 + 1);
          return prev;
        });
      }, 300);
    } else {
      if (progress > 0) {
        // Complete the progress to 100%
        setProgress(100);
        timer = setTimeout(() => {
          setVisible(false);
          setProgress(0);
        }, 400);
      } else {
        setVisible(false);
      }
    }

    return () => {
      clearTimeout(timer);
      clearInterval(progressInterval);
    };
  }, [isLoading]);

  if (!visible && progress === 0) return null;

  return (
    <div
      id="top-progress-indicator"
      className={`fixed top-0 left-0 right-0 z-50 pointer-events-none transition-opacity duration-300 ${
        visible ? "opacity-100" : "opacity-0"
      }`}
    >
      {/* Background Track */}
      <div className="relative h-[2.5px] w-full bg-muted/40 overflow-hidden">
        {/* Main Progress Fill */}
        <div
          className="h-full bg-foreground transition-all duration-300 ease-out relative"
          style={{ width: `${progress}%` }}
        >
          {/* Shimmer / Glow tip */}
          <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-r from-transparent to-foreground shadow-[0_0_12px_rgba(0,0,0,0.35)] dark:shadow-[0_0_14px_rgba(255,255,255,0.7)]" />
        </div>

        {/* Indeterminate moving beam overlay while loading */}
        {isLoading && (
          <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-foreground/30 dark:via-foreground/50 to-transparent animate-indeterminate" />
        )}
      </div>

      {/* Subtle soft ambient blur reflection line below track */}
      <div
        className="h-1.5 w-full bg-gradient-to-b from-foreground/15 to-transparent blur-[2px] transition-all duration-300"
        style={{ width: `${progress}%` }}
      />

      {/* Subtle Floating Status Pill (Centered, non-intrusive) */}
      {isLoading && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background/90 backdrop-blur-md border border-border text-[10px] sm:text-xs font-medium text-foreground shadow-sm animate-in fade-in slide-in-from-top-1 duration-200">
          <Sparkles className="h-3 w-3 text-foreground animate-spin [animation-duration:3s]" />
          <span>{message}</span>
          <span className="flex h-1.5 w-1.5 relative ml-0.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-foreground opacity-75" />
            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-foreground" />
          </span>
        </div>
      )}
    </div>
  );
};
