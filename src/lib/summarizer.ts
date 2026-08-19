export type SummaryLength = "Concise" | "Balanced" | "Detailed";

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: string;
}

export interface SummaryResult {
  overview: string;
  keyPoints: string[];
  concepts: string[];
  actionItems: string[];
  stats: {
    originalWords: number;
    summaryWords: number;
    reductionPercentage: number;
    readingTimeMinutes: number;
  };
}

export async function summarizeNotes(
  text: string,
  length: SummaryLength
): Promise<SummaryResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error("No text provided");
  }

  const originalWords = cleanText.split(/\s+/).filter((w) => w.length > 0).length;

  const response = await fetch("/api/summarize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleanText, length }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to summarize notes.");
  }

  const result = await response.json();

  // Calculate stats on the client
  const summaryTextForCounting = `${result.overview} ${(result.keyPoints || []).join(" ")} ${(result.concepts || []).join(" ")} ${(result.actionItems || []).join(" ")}`;
  const summaryWords = summaryTextForCounting.split(/\s+/).filter((w) => w.length > 0).length;
  
  const reductionPercentage = Math.max(0, Math.round(((originalWords - summaryWords) / originalWords) * 100));
  const readingTimeMinutes = Math.max(1, Math.ceil(summaryWords / 200));

  return {
    overview: result.overview,
    keyPoints: result.keyPoints || [],
    concepts: result.concepts || [],
    actionItems: result.actionItems || [],
    stats: {
      originalWords,
      summaryWords,
      reductionPercentage,
      readingTimeMinutes,
    },
  };
}

export async function generateQuiz(text: string): Promise<QuizQuestion[]> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error("No text provided");
  }

  const response = await fetch("/api/quiz", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: cleanText }),
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Failed to generate quiz.");
  }

  return response.json();
}
