import type { SummaryResult, SummaryLength } from "./lib/summarizer";

export type Theme = "light" | "dark" | "system";

export interface Settings {
  theme: Theme;
  autoSave: boolean;
  reduceMotion: boolean;
}

export interface AppState {
  notes: string;
  summary: SummaryResult | null;
  summaryLength: SummaryLength;
  isSummarizing: boolean;
  settings: Settings;
}
