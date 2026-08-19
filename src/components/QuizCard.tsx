import { QuizQuestion } from "../lib/summarizer";
import { cn } from "../lib/utils";
import { CheckCircle2, XCircle } from "lucide-react";
import React from "react";

interface QuizCardProps {
  index: number;
  question: QuizQuestion;
  answer: string | undefined;
  onAnswer: (id: string, answer: string) => void;
}

export const QuizCard: React.FC<QuizCardProps> = ({ index, question, answer, onAnswer }) => {
  const isAnswered = !!answer;
  const isCorrect = answer === question.correctAnswer;

  return (
    <div className="rounded-xl border border-border bg-background p-3.5 sm:p-5 shadow-sm space-y-2.5 sm:space-y-4 transition-all">
      <div className="flex items-start justify-between gap-3 sm:gap-4">
        <h4 className="text-xs sm:text-sm font-medium leading-relaxed text-foreground">
          <span className="text-muted-foreground mr-1.5 sm:mr-2">{index + 1}.</span>
          {question.question}
        </h4>
        {isAnswered && (
          isCorrect ? (
            <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-green-500 shrink-0 mt-0.5" />
          ) : (
            <XCircle className="h-4 w-4 sm:h-5 sm:w-5 text-red-500 shrink-0 mt-0.5" />
          )
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
        {question.options && question.options.map((opt, j) => {
          const isSelected = answer === opt;
          const isOptionCorrect = opt === question.correctAnswer;
          
          let buttonClass = "border-border bg-transparent hover:bg-muted/50";
          if (isAnswered) {
            if (isOptionCorrect) buttonClass = "border-green-500 bg-green-500/10 text-green-700 dark:text-green-400";
            else if (isSelected && !isOptionCorrect) buttonClass = "border-red-500 bg-red-500/10 text-red-700 dark:text-red-400";
            else buttonClass = "border-border bg-transparent opacity-30";
          } else if (isSelected) {
            buttonClass = "border-foreground bg-foreground text-background";
          }

          return (
            <button
              key={j}
              disabled={isAnswered}
              onClick={() => onAnswer(question.id, opt)}
              className={cn("text-left px-3 sm:px-4 py-2 sm:py-3 rounded-lg border text-xs sm:text-sm transition-all duration-200", buttonClass)}
            >
              {opt}
            </button>
          );
        })}
      </div>
    </div>
  );
};
