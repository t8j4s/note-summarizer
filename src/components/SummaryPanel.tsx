import { useState, useEffect } from "react";
import { Download, Check, Copy, RefreshCw, FileText, BrainCircuit, Volume2, Square } from "lucide-react";
import { SummaryResult, SummaryLength, QuizQuestion } from "../lib/summarizer";
import { Button } from "./ui/Button";
import { IconButton } from "./ui/IconButton";
import { downloadFile, cn } from "../lib/utils";
import { QuizCard } from "./QuizCard";

interface SummaryPanelProps {
  summary: SummaryResult | null;
  summaryLength: SummaryLength;
  setSummaryLength: (length: SummaryLength) => void;
  isSummarizing: boolean;
  onRegenerate: () => void;
  quiz: QuizQuestion[] | null;
  isGeneratingQuiz: boolean;
  onGenerateQuiz: () => void;
}

export function SummaryPanel({
  summary,
  summaryLength,
  setSummaryLength,
  isSummarizing,
  onRegenerate,
  quiz,
  isGeneratingQuiz,
  onGenerateQuiz,
}: SummaryPanelProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"summary" | "quiz">("summary");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    // Cancel speech when component unmounts or summary changes
    return () => {
      window.speechSynthesis.cancel();
    };
  }, [summary]);

  const handleCopy = async () => {
    if (!summary) return;
    const text = formatSummaryForExport(summary);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error("Failed to copy", err);
    }
  };

  const handleDownload = () => {
    if (!summary) return;
    const text = formatSummaryForExport(summary);
    downloadFile(text, "Summary.md");
  };

  const handleListen = () => {
    if (!summary) return;
    
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    let textToSpeak = `Overview. ${summary.overview} `;
    if (summary.keyPoints && summary.keyPoints.length > 0) {
      textToSpeak += `Key Points. ${summary.keyPoints.join(". ")} `;
    }
    if (summary.actionItems && summary.actionItems.length > 0) {
      textToSpeak += `Action Items. ${summary.actionItems.join(". ")} `;
    }

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const formatSummaryForExport = (data: SummaryResult) => {
    let result = `# Overview\n${data.overview}\n\n`;
    
    if (data.keyPoints.length > 0) {
      result += `## Key Points\n`;
      data.keyPoints.forEach((kp) => {
        result += `- ${kp}\n`;
      });
      result += `\n`;
    }

    if (data.concepts.length > 0) {
      result += `## Important Concepts\n${data.concepts.join(", ")}\n\n`;
    }

    if (data.actionItems.length > 0) {
      result += `## Action Items\n`;
      data.actionItems.forEach((ai) => {
        result += `- [ ] ${ai}\n`;
      });
      result += `\n`;
    }

    return result.trim();
  };

  const handleAnswer = (questionId: string, answer: string) => {
    setAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const resetQuiz = () => {
    setAnswers({});
    onGenerateQuiz();
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-panel overflow-hidden shadow-sm">
      {/* Header & Tabs */}
      <div className="flex items-center justify-between border-b border-border bg-muted/30 px-3 sm:px-4">
        <div className="flex gap-2 sm:gap-4">
          <button
            onClick={() => setActiveTab("summary")}
            className={cn(
              "py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors relative -mb-[1px]",
              activeTab === "summary" 
                ? "border-foreground text-foreground" 
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            Summary
          </button>
          <button
            onClick={() => setActiveTab("quiz")}
            className={cn(
              "py-2 sm:py-3 text-xs sm:text-sm font-medium border-b-2 transition-colors relative -mb-[1px]",
              activeTab === "quiz" 
                ? "border-foreground text-foreground" 
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            Quiz
          </button>
        </div>
        
        {activeTab === "summary" && summary && !isSummarizing && (
          <div className="flex items-center gap-0.5 sm:gap-1">
            <IconButton onClick={handleListen} title={isSpeaking ? "Stop listening" : "Listen to summary"}>
              {isSpeaking ? <Square className="h-3.5 w-3.5 fill-current" /> : <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            </IconButton>
            <IconButton onClick={handleCopy} title="Copy to clipboard">
              {copied ? <Check className="h-3.5 w-3.5 text-green-500" /> : <Copy className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            </IconButton>
            <IconButton onClick={handleDownload} title="Download as .md">
              <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </IconButton>
            <IconButton onClick={onRegenerate} title="Regenerate">
              <RefreshCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </IconButton>
          </div>
        )}
        
        {activeTab === "quiz" && quiz && !isGeneratingQuiz && (
          <div className="flex items-center gap-0.5 sm:gap-1">
            <IconButton onClick={resetQuiz} title="Regenerate Quiz">
              <RefreshCw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </IconButton>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-3 sm:p-6">
        {activeTab === "summary" ? (
          isSummarizing ? (
            <div className="flex h-full flex-col justify-center items-center text-muted-foreground animate-pulse space-y-4">
              <div className="h-8 w-8 rounded-full border-2 border-muted-foreground border-t-foreground animate-spin" />
              <p className="text-sm font-medium">Analyzing your notes with AI...</p>
              <div className="w-full max-w-sm space-y-2 mt-4 opacity-50">
                 <div className="h-4 bg-muted rounded w-full" />
                 <div className="h-4 bg-muted rounded w-5/6" />
                 <div className="h-4 bg-muted rounded w-4/6" />
              </div>
            </div>
          ) : summary ? (
            <div className="space-y-4 sm:space-y-8 animate-in fade-in duration-500 pb-2">
              {/* Toolbar */}
              <div className="flex items-center justify-center -mt-1 sm:-mt-2 mb-3 sm:mb-6">
                <div className="inline-flex items-center rounded-lg border border-border p-0.5 sm:p-1 bg-background shadow-sm">
                  {(["Concise", "Balanced", "Detailed"] as SummaryLength[]).map((len) => (
                    <button
                      key={len}
                      onClick={() => setSummaryLength(len)}
                      className={cn(
                        "px-2.5 sm:px-3 py-0.5 sm:py-1 text-[11px] sm:text-xs font-medium rounded-md transition-colors",
                        summaryLength === len
                          ? "bg-foreground text-background shadow-sm"
                          : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      )}
                    >
                      {len}
                    </button>
                  ))}
                </div>
              </div>

              {/* Overview */}
              <section>
                <h3 className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 sm:mb-2">Overview</h3>
                <p className="text-xs sm:text-sm leading-relaxed text-foreground">{summary.overview}</p>
              </section>

              {/* Key Points */}
              {summary.keyPoints && summary.keyPoints.length > 0 && (
                <section>
                  <h3 className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 sm:mb-3">Key Points</h3>
                  <ul className="space-y-1.5 sm:space-y-2">
                    {summary.keyPoints.map((point, i) => (
                      <li key={i} className="flex text-xs sm:text-sm leading-relaxed text-foreground">
                        <span className="mr-1.5 sm:mr-2 text-muted-foreground/60">•</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Concepts */}
              {summary.concepts && summary.concepts.length > 0 && (
                <section>
                  <h3 className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 sm:mb-3">Important Concepts</h3>
                  <div className="flex flex-wrap gap-1.5 sm:gap-2">
                    {summary.concepts.map((concept, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2 sm:px-2.5 py-0.5 text-[11px] sm:text-xs font-medium text-foreground"
                      >
                        {concept}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Action Items */}
              {summary.actionItems && summary.actionItems.length > 0 && (
                <section>
                  <h3 className="text-[10px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5 sm:mb-3">Action Items</h3>
                  <ul className="space-y-1.5 sm:space-y-2">
                    {summary.actionItems.map((item, i) => (
                      <li key={i} className="flex items-start text-xs sm:text-sm leading-relaxed text-foreground">
                         <div className="mr-1.5 sm:mr-2 mt-0.5 flex h-3.5 w-3.5 sm:h-4 sm:w-4 items-center justify-center rounded border border-border bg-background shrink-0">
                           <div className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-sm bg-transparent" />
                         </div>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center px-4 py-8">
              <div className="mb-3 sm:mb-4 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-muted/50 text-muted-foreground">
                <FileText className="h-5 w-5 sm:h-6 sm:w-6 stroke-[1.5]" />
              </div>
              <h3 className="text-xs sm:text-sm font-medium text-foreground mb-1">Your summary will appear here.</h3>
              <p className="text-[11px] sm:text-xs text-muted-foreground max-w-[250px]">
                Add some notes and click Summarize to turn long text into clear ideas.
              </p>
            </div>
          )
        ) : (
          // Quiz Tab Content
          isGeneratingQuiz ? (
            <div className="flex h-full flex-col justify-center items-center text-muted-foreground animate-pulse space-y-4">
              <div className="h-8 w-8 rounded-full border-2 border-muted-foreground border-t-foreground animate-spin" />
              <p className="text-sm font-medium">Crafting your quiz with AI...</p>
              <div className="w-full max-w-sm space-y-2 mt-4 opacity-50">
                 <div className="h-4 bg-muted rounded w-full" />
                 <div className="h-4 bg-muted rounded w-5/6" />
              </div>
            </div>
          ) : quiz && quiz.length > 0 ? (
            <div className="space-y-8 animate-in fade-in duration-500 pb-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Knowledge Check</h3>
                <span className="text-xs font-medium bg-muted px-2 py-1 rounded-md text-muted-foreground">
                  {Object.keys(answers).length} / {quiz.length} Answered
                </span>
              </div>
              
              {quiz.map((q, i) => (
                 <QuizCard
                   key={q.id}
                   index={i}
                   question={q}
                   answer={answers[q.id]}
                   onAnswer={handleAnswer}
                 />
              ))}
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-center px-4 py-8">
              <div className="mb-3 sm:mb-4 flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-muted/50 text-muted-foreground">
                <BrainCircuit className="h-5 w-5 sm:h-6 sm:w-6 stroke-[1.5]" />
              </div>
              <h3 className="text-xs sm:text-sm font-medium text-foreground mb-1">Test your knowledge</h3>
              <p className="text-[11px] sm:text-xs text-muted-foreground max-w-[250px] mb-4 sm:mb-6">
                Generate a quick multiple-choice quiz based on your notes to test your retention.
              </p>
              <Button size="sm" onClick={onGenerateQuiz} className="text-xs h-7 sm:h-8 px-3">
                Generate Quiz
              </Button>
            </div>
          )
        )}
      </div>

      {activeTab === "summary" && summary && !isSummarizing && (
        <div className="border-t border-border bg-background px-3 sm:px-4 py-2 sm:py-3 flex items-center justify-between text-[11px] sm:text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5 sm:gap-4">
            <div className="flex flex-col">
              <span className="font-medium text-foreground">{summary.stats.originalWords}</span>
              <span className="text-[9px] sm:text-[10px] uppercase tracking-wider">Original</span>
            </div>
            <div className="flex flex-col">
              <span className="font-medium text-foreground">{summary.stats.summaryWords}</span>
              <span className="text-[9px] sm:text-[10px] uppercase tracking-wider">Summary</span>
            </div>
            <div className="flex flex-col">
              <span className="font-medium text-green-600 dark:text-green-500">{summary.stats.reductionPercentage}%</span>
              <span className="text-[9px] sm:text-[10px] uppercase tracking-wider">Reduction</span>
            </div>
          </div>
          <div className="flex flex-col text-right">
            <span className="font-medium text-foreground">~{summary.stats.readingTimeMinutes} min</span>
            <span className="text-[9px] sm:text-[10px] uppercase tracking-wider">Read time</span>
          </div>
        </div>
      )}
    </div>
  );
}
