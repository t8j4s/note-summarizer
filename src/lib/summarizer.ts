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

export async function extractTextFromImage(imageBase64: string, mimeType = "image/jpeg"): Promise<string> {
  try {
    const response = await fetch("/api/extract-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64, mimeType }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "OCR document parsing failed.");
    }

    const result = await response.json();
    return result.text || "";
  } catch (err: any) {
    console.error("OCR request failed:", err);
    throw new Error(err.message || "Could not extract text from document image.");
  }
}

export async function summarizeNotes(
  text: string,
  length: SummaryLength
): Promise<SummaryResult> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error("No notes or text content was provided to summarize.");
  }

  const originalWords = cleanText.split(/\s+/).filter((w) => w.length > 0).length;

  let response: Response;
  try {
    response = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleanText, length }),
    });
  } catch (networkErr: any) {
    throw new Error("Network error connecting to the summarization service. Please check your connection.");
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Failed to summarize notes (${response.status}). Please try again.`);
  }

  const result = await response.json();

  if (!result || typeof result !== "object" || !result.overview) {
    throw new Error("Received an incomplete response from the AI summarizer.");
  }

  // Calculate stats on the client
  const summaryTextForCounting = `${result.overview} ${(result.keyPoints || []).join(" ")} ${(result.concepts || []).join(" ")} ${(result.actionItems || []).join(" ")}`;
  const summaryWords = summaryTextForCounting.split(/\s+/).filter((w) => w.length > 0).length;
  
  const reductionPercentage = Math.max(0, Math.round(((originalWords - summaryWords) / originalWords) * 100));
  const readingTimeMinutes = Math.max(1, Math.ceil(summaryWords / 200));

  return {
    overview: result.overview,
    keyPoints: Array.isArray(result.keyPoints) ? result.keyPoints : [],
    concepts: Array.isArray(result.concepts) ? result.concepts : [],
    actionItems: Array.isArray(result.actionItems) ? result.actionItems : [],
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
    throw new Error("No text provided to generate a quiz.");
  }

  let response: Response;
  try {
    response = await fetch("/api/quiz", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: cleanText }),
    });
  } catch (networkErr: any) {
    throw new Error("Network error connecting to the quiz service. Please check your connection.");
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Failed to generate quiz (${response.status}).`);
  }

  return response.json();
}
