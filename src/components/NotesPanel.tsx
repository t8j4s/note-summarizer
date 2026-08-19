import React, { useRef, useState, useEffect } from "react";
import { Copy, Trash2, ArrowRight, Upload } from "lucide-react";
import { Button } from "./ui/Button";
import { countWords, formatReadingTime } from "../lib/utils";
import * as pdfjsLib from "pdfjs-dist";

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
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const wordCount = countWords(notes);
  const readingTime = formatReadingTime(wordCount);

  useEffect(() => {
    // Configure PDF.js worker using unpkg CDN to match installed version
    pdfjsLib.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.js`;
  }, []);

  // Auto resize
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [notes]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setNotes(notes + (notes.length > 0 && !notes.endsWith("\n") ? "\n" : "") + text);
    } catch (err) {
      console.error("Failed to read clipboard", err);
    }
  };

  const processFile = async (file: File) => {
    try {
      setIsUploading(true);
      
      const updateNotes = (newText: string) => {
        // If the current notes are empty or start with the sample text, overwrite it.
        if (notes.trim() === "" || notes.startsWith("Introduction to Machine Learning")) {
          setNotes(newText);
        } else {
          // Otherwise append
          setNotes(notes + (notes.length > 0 && !notes.endsWith("\n") ? "\n\n" : "") + newText);
        }
      };

      if (file.name.toLowerCase().endsWith(".pdf")) {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        let text = "";
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map((item: any) => item.str).join(" ") + "\n";
        }
        updateNotes(text);
      } else if (file.type.startsWith("text/") || file.name.toLowerCase().endsWith(".md") || file.name.toLowerCase().endsWith(".txt")) {
        const text = await file.text();
        updateNotes(text);
      }
    } catch (error) {
      console.error("Error reading file", error);
      alert("Failed to read file contents.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      processFile(file);
    }
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-panel overflow-hidden shadow-sm transition-colors focus-within:border-foreground/30 focus-within:ring-1 focus-within:ring-foreground/10">
      <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-muted/30">
        <div>
          <h2 className="text-sm font-medium text-foreground">Your notes</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Paste your notes, lecture material, or study content.
          </p>
        </div>
        <div className="flex gap-2">
          {notes.length === 0 && (
            <Button variant="secondary" size="sm" onClick={handlePaste}>
              <Copy className="mr-1.5 h-3.5 w-3.5" />
              Paste
            </Button>
          )}
        </div>
      </div>

      <div
        className={`relative flex-1 p-4 transition-colors ${
          isDragging ? "bg-muted/50" : "bg-transparent"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <textarea
          ref={textareaRef}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Paste your notes here... You can also drag and drop a .txt, .md, or .pdf file."
          className="h-full w-full resize-none bg-transparent text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:outline-none"
          spellCheck={false}
        />
        <input
          type="file"
          accept=".txt,.md,.pdf"
          ref={fileInputRef}
          onChange={handleFileUpload}
          className="hidden"
        />
      </div>

      <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-background">
        <div className="text-xs text-muted-foreground font-medium">
          {wordCount} words · {readingTime}
        </div>
        <div className="flex gap-2 items-center">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading || isSummarizing}
          >
            {isUploading ? (
              <div className="h-3.5 w-3.5 mr-1.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <Upload className="mr-1.5 h-3.5 w-3.5" />
            )}
            Upload File
          </Button>

          {notes.length > 0 && (
             <Button
               variant="ghost"
               size="sm"
               onClick={onClear}
               className="text-muted-foreground hover:text-red-500"
               disabled={isUploading || isSummarizing}
             >
               <Trash2 className="mr-1.5 h-3.5 w-3.5" />
               Clear
             </Button>
          )}
          <Button
            variant="primary"
            size="sm"
            onClick={onSummarize}
            disabled={wordCount < 10 || isSummarizing || isUploading}
          >
            {isSummarizing ? "Analyzing..." : "Summarize"}
            {!isSummarizing && <ArrowRight className="ml-1.5 h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
