import React, { useRef, useState, useEffect, useCallback } from "react";
import { 
  Copy, Trash2, ArrowRight, Upload, CheckCircle2, AlertCircle, 
  FileText, Image as ImageIcon, X, FileCheck2, Loader2, 
  Mic, Maximize2, Minimize2, Radio 
} from "lucide-react";
import { Button } from "./ui/Button";
import { countWords, formatReadingTime } from "../lib/utils";
import { extractTextFromImage } from "../lib/summarizer";
import * as pdfjsLib from "pdfjs-dist";

// Declare global types for Web Speech API
declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export interface UploadedFileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  status: "uploading" | "processing" | "success" | "error";
  statusMessage?: string;
  pageCount?: number;
  wordCount?: number;
}

interface NotesPanelProps {
  notes: string;
  setNotes: (notes: string) => void;
  onSummarize: () => void;
  isSummarizing: boolean;
  onClear: () => void;
}

export function NotesPanel({
  notes,
  setNotes,
  onSummarize,
  isSummarizing,
  onClear,
}: NotesPanelProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string>("");
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileItem[]>([]);

  // Speech to Text (Listen) states
  const [isListening, setIsListening] = useState(false);
  const [interimSpeech, setInterimSpeech] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);

  // Full text expanded view toggle
  const [isFullExpanded, setIsFullExpanded] = useState(false);

  const wordCount = countWords(notes);
  const readingTime = formatReadingTime(wordCount);

  useEffect(() => {
    // Configure PDF.js worker using unpkg CDN with verified js extension
    pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.js`;
  }, []);

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          // ignore
        }
      }
    };
  }, []);

  const notesRef = useRef(notes);
  const baseNotesBeforeListenRef = useRef("");

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  /**
   * Speech-to-Text Dictation (Listen) - Fixed against duplication
   */
  const toggleListening = useCallback(() => {
    if (isListening) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {
          console.error(e);
        }
      }
      setIsListening(false);
      setInterimSpeech("");
      return;
    }

    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setSpeechError("Speech recognition is not supported in your current browser. Please use Chrome, Edge, or Safari.");
      setTimeout(() => setSpeechError(null), 5000);
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      // Take a single immutable snapshot of current notes when session begins
      const currentNotes = notesRef.current;
      if (currentNotes.trim() === "" || currentNotes.startsWith("Introduction to Machine Learning")) {
        baseNotesBeforeListenRef.current = "";
      } else {
        baseNotesBeforeListenRef.current = currentNotes;
      }

      recognition.onstart = () => {
        setIsListening(true);
        setSpeechError(null);
      };

      recognition.onresult = (event: any) => {
        let sessionFinalText = "";
        let sessionInterimText = "";

        // Deterministically compute full session transcript from index 0 to eliminate duplicates
        for (let i = 0; i < event.results.length; ++i) {
          const item = event.results[i];
          const transcript = item[0]?.transcript || "";
          if (item.isFinal) {
            sessionFinalText += (sessionFinalText ? " " : "") + transcript.trim();
          } else {
            sessionInterimText += (sessionInterimText ? " " : "") + transcript.trim();
          }
        }

        setInterimSpeech(sessionInterimText);

        const base = baseNotesBeforeListenRef.current;
        const spoken = sessionFinalText.trim();

        if (spoken.length > 0) {
          if (base.length > 0) {
            const connector = base.endsWith("\n") || base.endsWith(" ") ? "" : " ";
            setNotes(base + connector + spoken);
          } else {
            setNotes(spoken);
          }
        }
      };

      recognition.onerror = (event: any) => {
        console.error("Speech recognition error:", event.error);
        if (event.error === "not-allowed") {
          setSpeechError("Microphone access was denied. Please allow microphone permissions in your browser.");
        } else if (event.error !== "no-speech") {
          setSpeechError(`Speech recognition error: ${event.error}`);
        }
        setIsListening(false);
        setInterimSpeech("");
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimSpeech("");
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err: any) {
      console.error("Failed to start speech recognition", err);
      setSpeechError("Could not access microphone. Please check permissions.");
      setIsListening(false);
      setTimeout(() => setSpeechError(null), 5000);
    }
  }, [isListening, setNotes]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        if (notes.trim() === "" || notes.startsWith("Introduction to Machine Learning")) {
          setNotes(text);
        } else {
          setNotes(notes + (notes.length > 0 && !notes.endsWith("\n") ? "\n\n" : "") + text);
        }
      }
    } catch (err) {
      console.error("Failed to read clipboard", err);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  /**
   * Universal PDF parser that handles:
   * 1. Vector/text PDFs via pdfjs getTextContent()
   * 2. Scanned / image-only / photo PDFs via Canvas rendering + AI Vision OCR
   * 3. Mixed PDFs (some pages text, some scanned)
   */
  const parsePdfFile = async (
    file: File,
    onProgress?: (page: number, total: number, isOcr: boolean) => void
  ): Promise<{ text: string; pageCount: number }> => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;
    const pageTexts: string[] = [];

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      
      // Step 1: Attempt standard text extraction
      const textContent = await page.getTextContent();
      const rawText = textContent.items
        .map((item: any) => item.str || "")
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      // If page has substantial text (at least 30 characters), use it directly
      if (rawText.length >= 30) {
        onProgress?.(pageNum, totalPages, false);
        pageTexts.push(rawText);
      } else {
        // Step 2: Scanned / image PDF page fallback - render to canvas and perform OCR
        onProgress?.(pageNum, totalPages, true);
        try {
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          const context = canvas.getContext("2d");
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          if (context) {
            await page.render({ canvasContext: context, viewport }).promise;
            const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
            const ocrExtracted = await extractTextFromImage(dataUrl, "image/jpeg");
            if (ocrExtracted && ocrExtracted.trim().length > 0) {
              pageTexts.push(ocrExtracted.trim());
            } else if (rawText.length > 0) {
              pageTexts.push(rawText);
            }
          } else if (rawText.length > 0) {
            pageTexts.push(rawText);
          }
        } catch (ocrError) {
          console.warn(`OCR fallback error on page ${pageNum}:`, ocrError);
          if (rawText.length > 0) {
            pageTexts.push(rawText);
          }
        }
      }
    }

    return {
      text: pageTexts.join("\n\n"),
      pageCount: totalPages,
    };
  };

  /**
   * Process multiple files sequentially or concurrently
   */
  const processFiles = async (files: File[]) => {
    if (files.length === 0) return;

    setIsUploading(true);
    const newItems: UploadedFileItem[] = files.map((file) => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      name: file.name,
      size: file.size,
      type: file.type || (file.name.endsWith(".pdf") ? "application/pdf" : "text/plain"),
      status: "uploading",
      statusMessage: "Reading file...",
    }));

    // Add to state immediately so user sees them
    setUploadedFiles((prev) => [...prev, ...newItems]);

    const extractedContents: { fileName: string; text: string }[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const itemId = newItems[i].id;

      try {
        setUploadProgressText(`Processing ${file.name} (${i + 1}/${files.length})...`);
        
        // Update item status to processing
        setUploadedFiles((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? { ...item, status: "processing", statusMessage: "Extracting content..." }
              : item
          )
        );

        let extractedText = "";
        let pageCount: number | undefined;

        if (file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf") {
          const result = await parsePdfFile(file, (page, total, isOcr) => {
            setUploadedFiles((prev) =>
              prev.map((item) =>
                item.id === itemId
                  ? {
                      ...item,
                      statusMessage: isOcr
                        ? `Scanned page ${page}/${total} (AI OCR)...`
                        : `Reading page ${page}/${total}...`,
                      pageCount: total,
                    }
                  : item
              )
            );
          });
          extractedText = result.text;
          pageCount = result.pageCount;
        } else if (
          file.type.startsWith("image/") ||
          /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)
        ) {
          // Direct Image OCR
          setUploadedFiles((prev) =>
            prev.map((item) =>
              item.id === itemId ? { ...item, statusMessage: "Transcribing image (OCR)..." } : item
            )
          );
          const reader = new FileReader();
          const base64Promise = new Promise<string>((resolve, reject) => {
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
          const base64Data = await base64Promise;
          extractedText = await extractTextFromImage(base64Data, file.type || "image/jpeg");
        } else {
          // Text/Markdown/Code files
          extractedText = await file.text();
        }

        const cleanExtracted = extractedText.trim();
        const extractedWordCount = countWords(cleanExtracted);

        if (cleanExtracted.length === 0) {
          throw new Error("No readable text found in document.");
        }

        extractedContents.push({
          fileName: file.name,
          text: cleanExtracted,
        });

        // Mark this file as successfully uploaded with green tick
        setUploadedFiles((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: "success",
                  statusMessage: "Uploaded & parsed",
                  pageCount,
                  wordCount: extractedWordCount,
                }
              : item
          )
        );
      } catch (err: any) {
        console.error(`Error processing file ${file.name}:`, err);
        setUploadedFiles((prev) =>
          prev.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: "error",
                  statusMessage: err.message || "Failed to parse document",
                }
              : item
          )
        );
      }
    }

    // Now append or set all successfully extracted contents into notes textarea
    if (extractedContents.length > 0) {
      const combinedNewContent = extractedContents
        .map((item) =>
          extractedContents.length > 1 || notes.trim().length > 0
            ? `\n\n--- Document: ${item.fileName} ---\n\n${item.text}`
            : item.text
        )
        .join("\n\n")
        .trim();

      // If current notes are empty or sample notes, replace completely
      if (notes.trim() === "" || notes.startsWith("Introduction to Machine Learning")) {
        if (extractedContents.length === 1) {
          setNotes(extractedContents[0].text);
        } else {
          setNotes(combinedNewContent);
        }
      } else {
        // Append cleanly to existing notes
        setNotes(notes + (notes.endsWith("\n") ? "\n" : "\n\n") + combinedNewContent);
      }
    }

    setIsUploading(false);
    setUploadProgressText("");
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      processFiles(Array.from(files));
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleRemoveFileItem = (id: string) => {
    setUploadedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
      setIsListening(false);
    }
    setUploadedFiles([]);
    onClear();
  };

  return (
    <div
      className={`flex flex-col rounded-xl border border-border bg-panel shadow-sm transition-all focus-within:border-foreground/30 focus-within:ring-1 focus-within:ring-foreground/10 ${
        isFullExpanded ? "fixed inset-4 z-50 overflow-hidden bg-panel/95 backdrop-blur-md shadow-2xl" : "h-full overflow-hidden"
      }`}
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between border-b border-border px-3 py-2 sm:px-4 sm:py-3 bg-muted/30">
        <div>
          <h2 className="text-xs sm:text-sm font-medium text-foreground">Your notes & documents</h2>
          <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5">
            Type, paste, dictate with speech, or upload any PDF/document.
          </p>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          {/* Listen Button */}
          <Button
            variant={isListening ? "primary" : "secondary"}
            size="sm"
            onClick={toggleListening}
            className={`transition-all text-xs h-7 sm:h-8 px-2 sm:px-3 ${
              isListening
                ? "bg-red-600 hover:bg-red-700 text-white font-medium shadow-sm animate-pulse"
                : "text-foreground"
            }`}
            title={isListening ? "Click to stop listening" : "Click to speak & convert voice to text"}
          >
            {isListening ? (
              <>
                <Radio className="mr-1 h-3 w-3 sm:mr-1.5 sm:h-3.5 sm:w-3.5 text-white animate-spin" />
                Listening...
              </>
            ) : (
              <>
                <Mic className="mr-1 h-3 w-3 sm:mr-1.5 sm:h-3.5 sm:w-3.5 text-foreground/80" />
                Listen
              </>
            )}
          </Button>

          {/* Paste Button */}
          {notes.length === 0 && (
            <Button variant="secondary" size="sm" onClick={handlePaste} className="text-xs h-7 sm:h-8 px-2 sm:px-3">
              <Copy className="mr-1 h-3 w-3 sm:mr-1.5 sm:h-3.5 sm:w-3.5" />
              Paste
            </Button>
          )}

          {/* Full Expanded Toggle */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsFullExpanded(!isFullExpanded)}
            title={isFullExpanded ? "Exit full screen view" : "Expand to full screen view"}
            className="text-muted-foreground hover:text-foreground hidden sm:flex h-7 sm:h-8 px-2 sm:px-3"
          >
            {isFullExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Speech Recognition Active Status Indicator Banner */}
      {isListening && (
        <div className="bg-red-50 dark:bg-red-950/60 border-b border-red-200 dark:border-red-800/60 px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between text-[11px] sm:text-xs text-red-900 dark:text-red-200 animate-fadeIn">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="relative flex h-2 w-2 sm:h-2.5 sm:w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 sm:h-2.5 sm:w-2.5 bg-red-500"></span>
            </span>
            <span className="font-semibold">Speech active:</span>
            <span className="italic truncate text-foreground/80">
              {interimSpeech ? `"${interimSpeech}"` : "Speak clearly into your microphone..."}
            </span>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={toggleListening}
            className="h-6 sm:h-7 text-[11px] sm:text-xs px-2 border-red-300 dark:border-red-700 bg-white dark:bg-neutral-900 text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-900"
          >
            Stop
          </Button>
        </div>
      )}

      {/* Speech Error Banner */}
      {speechError && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800 px-3 py-1.5 sm:px-4 sm:py-2 flex items-center justify-between text-[11px] sm:text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>{speechError}</span>
          </div>
          <button onClick={() => setSpeechError(null)} className="p-0.5 opacity-70 hover:opacity-100">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Uploaded Files Status Bar (with Green Ticks) */}
      {uploadedFiles.length > 0 && (
        <div className="border-b border-border/80 bg-muted/20 px-2.5 py-2 sm:px-3.5 sm:py-2.5 space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] sm:text-xs font-semibold text-foreground/80 flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Uploaded Files ({uploadedFiles.filter((f) => f.status === "success").length}/{uploadedFiles.length})
            </span>
            <button
              onClick={() => setUploadedFiles([])}
              className="text-[10px] sm:text-[11px] text-muted-foreground hover:text-foreground transition-colors"
            >
              Dismiss list
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5 sm:gap-2 max-h-32 sm:max-h-36 overflow-y-auto pr-1">
            {uploadedFiles.map((file) => (
              <div
                key={file.id}
                className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs border transition-all ${
                  file.status === "success"
                    ? "bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-100"
                    : file.status === "error"
                    ? "bg-red-50/80 dark:bg-red-950/40 border-red-200 dark:border-red-800/80 text-red-950 dark:text-red-100"
                    : "bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/80 text-blue-950 dark:text-blue-100 animate-pulse"
                }`}
              >
                {/* File Icon */}
                {file.type.includes("pdf") ? (
                  <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-red-500" />
                ) : file.type.includes("image") ? (
                  <ImageIcon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-indigo-500" />
                ) : (
                  <FileText className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 text-muted-foreground" />
                )}

                {/* File Name & Size */}
                <div className="flex flex-col min-w-0 max-w-[140px] sm:max-w-[220px]">
                  <span className="font-medium truncate">{file.name}</span>
                  <span className="text-[9px] sm:text-[10px] opacity-75">
                    {formatFileSize(file.size)}
                    {file.pageCount ? ` · ${file.pageCount} pgs` : ""}
                    {file.wordCount ? ` · ${file.wordCount} words` : ""}
                  </span>
                </div>

                {/* Status Indicator: Green Tick or Loading or Error */}
                <div className="flex items-center gap-1 ml-0.5 sm:ml-1 shrink-0">
                  {file.status === "success" && (
                    <span
                      className="inline-flex items-center gap-0.5 sm:gap-1 text-[10px] sm:text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-100/90 dark:bg-emerald-900/60 px-1.5 py-0.5 rounded-md"
                      title="File processed and extracted successfully"
                    >
                      <CheckCircle2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-emerald-600 dark:text-emerald-400 stroke-[2.5]" />
                      Uploaded
                    </span>
                  )}

                  {file.status === "processing" && (
                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] text-blue-700 dark:text-blue-300 font-medium">
                      <Loader2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                      {file.statusMessage || "Parsing..."}
                    </span>
                  )}

                  {file.status === "uploading" && (
                    <span className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] text-blue-700 dark:text-blue-300 font-medium">
                      <Loader2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                      Reading...
                    </span>
                  )}

                  {file.status === "error" && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold text-red-700 dark:text-red-300 bg-red-100/80 dark:bg-red-900/50 px-1.5 py-0.5 rounded-md"
                      title={file.statusMessage}
                    >
                      <AlertCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-red-600 dark:text-red-400" />
                      Failed
                    </span>
                  )}

                  <button
                    onClick={() => handleRemoveFileItem(file.id)}
                    className="p-0.5 ml-0.5 rounded-md opacity-60 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
                  >
                    <X className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main Textarea Canvas with Default Scrollbar */}
      <div
        className={`relative flex-1 p-2.5 sm:p-4 transition-colors flex flex-col overflow-hidden ${
          isDragging ? "bg-muted/50 ring-2 ring-foreground/20 ring-inset" : "bg-transparent"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {isDragging && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-panel/90 backdrop-blur-xs pointer-events-none p-4 text-center">
            <Upload className="w-6 h-6 sm:w-8 sm:h-8 text-foreground/70 mb-1.5 sm:mb-2 animate-bounce" />
            <p className="text-xs sm:text-sm font-medium text-foreground">Drop multiple PDF, document, or image files here</p>
            <p className="text-[10px] sm:text-xs text-muted-foreground mt-0.5">Accepts text PDFs, scanned PDFs, images, .txt, and .md</p>
          </div>
        )}

        <textarea
          ref={textareaRef}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Type, paste, dictate with speech, or upload multiple files (supports all PDFs, scanned image PDFs, Word docs, photos, and markdown)..."
          className="w-full h-full min-h-[180px] sm:min-h-[260px] resize-none bg-transparent text-xs sm:text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none font-sans overflow-y-auto"
          spellCheck={false}
        />

        {/* Hidden Multiple File Input */}
        <input
          type="file"
          multiple
          accept=".pdf,.txt,.md,.png,.jpg,.jpeg,.webp,.doc,.docx"
          ref={fileInputRef}
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>

      {/* Panel Bottom Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between border-t border-border px-3 py-2 sm:px-4 sm:py-3 bg-background gap-2 sm:gap-3">
        <div className="text-[11px] sm:text-xs text-muted-foreground font-medium flex items-center gap-1.5 sm:gap-2">
          <span>{wordCount} words</span>
          <span>·</span>
          <span>{readingTime}</span>
          {isUploading && (
            <span className="text-blue-600 dark:text-blue-400 font-medium animate-pulse flex items-center gap-1 ml-1">
              <Loader2 className="w-3 h-3 animate-spin" />
              {uploadProgressText || "Reading documents..."}
            </span>
          )}
        </div>

        <div className="flex gap-1.5 sm:gap-2 items-center justify-end flex-wrap">
          {/* Upload Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading || isSummarizing}
            className="border-border hover:border-foreground/40 text-xs h-7 sm:h-8 px-2.5 sm:px-3"
          >
            {isUploading ? (
              <Loader2 className="h-3 w-3 sm:h-3.5 sm:w-3.5 mr-1 sm:mr-1.5 animate-spin text-foreground" />
            ) : (
              <Upload className="mr-1 sm:mr-1.5 h-3 w-3 sm:h-3.5 sm:w-3.5 text-foreground" />
            )}
            Upload Files
          </Button>

          {/* Clear Button */}
          {(notes.length > 0 || uploadedFiles.length > 0) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClearAll}
              className="text-muted-foreground hover:text-red-500 text-xs h-7 sm:h-8 px-2 sm:px-2.5"
              disabled={isUploading || isSummarizing}
            >
              <Trash2 className="mr-1 sm:mr-1.5 h-3 w-3 sm:h-3.5 sm:w-3.5" />
              Clear
            </Button>
          )}

          {/* Summarize Button */}
          <Button
            variant="primary"
            size="sm"
            onClick={onSummarize}
            disabled={wordCount < 5 || isSummarizing || isUploading}
            className="text-xs h-7 sm:h-8 px-3 sm:px-3.5"
          >
            {isSummarizing ? "Analyzing..." : "Summarize"}
            {!isSummarizing && <ArrowRight className="ml-1 sm:ml-1.5 h-3 w-3 sm:h-3.5 sm:w-3.5" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
