import { useState, useEffect, useCallback } from "react";
import { AppHeader } from "./components/AppHeader";
import { NotesPanel } from "./components/NotesPanel";
import { SummaryPanel } from "./components/SummaryPanel";
import { TopProgressBar } from "./components/TopProgressBar";
import { useLocalStorage } from "./hooks/useLocalStorage";
import { summarizeNotes, generateQuiz, SummaryResult, SummaryLength, QuizQuestion } from "./lib/summarizer";
import { Theme, Settings } from "./types";
import { Settings as SettingsIcon, X } from "lucide-react";
import { IconButton } from "./components/ui/IconButton";
import { Button } from "./components/ui/Button";

const SAMPLE_NOTES = `Introduction to Machine Learning

Machine Learning (ML) is a subset of artificial intelligence that involves training algorithms to learn from and make predictions or decisions based on data. Unlike traditional programming, where rules are explicitly coded, ML algorithms identify patterns in large datasets and build models to automate decision-making.

Supervised Learning
The most common paradigm is Supervised Learning. Here, the algorithm is trained on a labeled dataset, meaning that each example in the training data is paired with the correct output. For instance, if we want to predict house prices, our training data would include features like the number of bedrooms, square footage, and location, along with the actual sale price (the label). The model learns the relationship between features and labels to predict prices for new, unseen houses.

Neural Networks
Inspired by the human brain, Neural Networks are at the core of deep learning. They consist of layers of interconnected nodes (neurons). There is an input layer, one or more hidden layers, and an output layer. As data passes through these layers, the network adjusts its internal parameters (weights and biases) to minimize the error in its predictions. This requires a massive amount of training data and significant computational power.

Important Reminders
You must review chapter 4 before the midterm exam.
Practice the examples provided in the textbook carefully.
Ensure that you complete assignment 3 by Friday.
The fundamental challenge in ML is generalization: ensuring the model performs well on new data, not just the data it was trained on (overfitting).`;

export default function App() {
  const [settings, setSettings] = useLocalStorage<Settings>("summarizer_settings", {
    theme: "system",
    autoSave: true,
    reduceMotion: false,
  });

  const [notes, setNotes] = useLocalStorage<string>("summarizer_notes", "");
  const [summary, setSummary] = useLocalStorage<SummaryResult | null>("summarizer_summary", null);
  const [summaryLength, setSummaryLength] = useLocalStorage<SummaryLength>("summarizer_length", "Balanced");
  const [quiz, setQuiz] = useLocalStorage<QuizQuestion[] | null>("summarizer_quiz", null);
  
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Apply theme
  useEffect(() => {
    const applyTheme = (theme: Theme) => {
      const root = window.document.documentElement;
      root.classList.remove("light", "dark");
      
      if (theme === "system") {
        const systemTheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        root.classList.add(systemTheme);
      } else {
        root.classList.add(theme);
      }
    };
    applyTheme(settings.theme);
  }, [settings.theme]);

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleSummarize();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        document.querySelector("textarea")?.focus();
      }
      if (e.key === "Escape") {
        setShowSettings(false);
        setShowShortcuts(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [notes, summaryLength]);

  const handleSummarize = async () => {
    if (notes.trim().length < 20) {
      setError("Please add a little more text to create a useful summary.");
      setTimeout(() => setError(null), 3000);
      return;
    }
    
    setIsSummarizing(true);
    setError(null);
    try {
      const result = await summarizeNotes(notes, summaryLength);
      setSummary(result);
    } catch (err: any) {
      console.error(err);
      setError(err?.message || "Something went wrong while summarizing. Please try again.");
      setTimeout(() => setError(null), 5000);
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleLengthChange = (length: SummaryLength) => {
    setSummaryLength(length);
    if (summary) {
      // Re-summarize if we already have a summary
      handleSummarize();
    }
  };

  const loadSample = () => {
    setNotes(SAMPLE_NOTES);
    setSummary(null);
    setQuiz(null);
  };

  const handleClearNotes = () => {
    setNotes("");
    setSummary(null);
    setQuiz(null);
  };

  const handleGenerateQuiz = async () => {
    if (notes.trim().length < 20) {
      setError("Please add a little more text to generate a quiz.");
      setTimeout(() => setError(null), 3000);
      return;
    }
    setIsGeneratingQuiz(true);
    setError(null);
    try {
      const result = await generateQuiz(notes);
      setQuiz(result);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to generate quiz.");
      setTimeout(() => setError(null), 4000);
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const toggleTheme = () => {
    const newTheme = settings.theme === "light" ? "dark" : settings.theme === "dark" ? "system" : "light";
    setSettings({ ...settings, theme: newTheme });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans relative">
      <TopProgressBar
        isLoading={isSummarizing || isGeneratingQuiz}
        message={isSummarizing ? "Analyzing notes with AI..." : "Generating quiz with AI..."}
      />
      <AppHeader
        theme={settings.theme}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setShowSettings(true)}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />

      <main className="flex-1 flex flex-col max-w-7xl mx-auto w-full p-2.5 sm:p-4 lg:p-6 lg:py-8">
        
        {/* Hero Section */}
        <div className="mb-3 sm:mb-6 lg:mb-8 flex flex-col items-start md:flex-row md:items-end justify-between gap-2 sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight text-foreground mb-0.5 sm:mb-1">Summarize your notes.</h1>
            <p className="text-xs sm:text-sm lg:text-base text-muted-foreground">Turn long notes into clear, useful takeaways.</p>
          </div>
          {notes.length === 0 && (
             <Button variant="secondary" size="sm" onClick={loadSample} className="text-xs sm:text-sm h-7 sm:h-8 px-2.5 sm:px-3">
               Try an example
             </Button>
          )}
        </div>

        {/* Workspace */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 lg:gap-6 min-h-[420px] sm:min-h-[500px]">
          <NotesPanel
            notes={notes}
            setNotes={setNotes}
            onSummarize={handleSummarize}
            isSummarizing={isSummarizing}
            onClear={handleClearNotes}
          />
          <SummaryPanel
            summary={summary}
            summaryLength={summaryLength}
            setSummaryLength={handleLengthChange}
            isSummarizing={isSummarizing}
            onRegenerate={handleSummarize}
            quiz={quiz}
            isGeneratingQuiz={isGeneratingQuiz}
            onGenerateQuiz={handleGenerateQuiz}
          />
        </div>

        <p className="mt-4 sm:mt-6 text-center text-[11px] sm:text-xs text-muted-foreground">
          Your notes stay in your browser. All summarization runs locally.
        </p>

      </main>

      {/* Error Toast */}
      {error && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-800 dark:text-red-200 px-4 py-3 rounded-lg shadow-lg text-sm font-medium animate-in slide-in-from-bottom-5">
          {error}
        </div>
      )}

      {/* Settings Modal Overlay */}
      {showSettings && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-panel border border-border rounded-xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h3 className="font-semibold text-sm">Settings</h3>
              <IconButton onClick={() => setShowSettings(false)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Theme</span>
                <select
                  value={settings.theme}
                  onChange={(e) => setSettings({ ...settings, theme: e.target.value as Theme })}
                  className="bg-background border border-border rounded-md text-sm px-2 py-1 focus:outline-none focus:ring-1 focus:ring-foreground/30"
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="system">System</option>
                </select>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Auto-save Notes</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={settings.autoSave}
                    onChange={(e) => setSettings({ ...settings, autoSave: e.target.checked })}
                  />
                  <div className="w-9 h-5 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-foreground"></div>
                </label>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shortcuts Modal Overlay */}
      {showShortcuts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-panel border border-border rounded-xl shadow-xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <h3 className="font-semibold text-sm">Keyboard Shortcuts</h3>
              <IconButton onClick={() => setShowShortcuts(false)}>
                <X className="h-4 w-4" />
              </IconButton>
            </div>
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Summarize notes</span>
                <div className="flex gap-1">
                  <kbd className="px-2 py-1 bg-muted border border-border rounded-md text-xs font-mono">⌘</kbd>
                  <kbd className="px-2 py-1 bg-muted border border-border rounded-md text-xs font-mono">Enter</kbd>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Focus notes</span>
                <div className="flex gap-1">
                  <kbd className="px-2 py-1 bg-muted border border-border rounded-md text-xs font-mono">⌘</kbd>
                  <kbd className="px-2 py-1 bg-muted border border-border rounded-md text-xs font-mono">K</kbd>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Close modals</span>
                <kbd className="px-2 py-1 bg-muted border border-border rounded-md text-xs font-mono">Esc</kbd>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
