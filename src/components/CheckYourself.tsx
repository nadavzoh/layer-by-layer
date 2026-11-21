import { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';

export interface CheckQuestion {
  id: string;
  prompt: string;
  options: { id: string; label: string }[];
  correctId: string;
  explanation: string;
}

interface CheckYourselfProps {
  chapterId: string;
  title?: string;
  questions: CheckQuestion[];
  onChapterCompleted?: (chapterId: string) => void;
}

const STORAGE_KEY = 'layer-by-layer:completed-checks';

function readStored(): Record<string, Record<string, string>> {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

export function getCompletedChapters(): Set<string> {
  const stored = readStored();
  const done = new Set<string>();
  for (const [ch, answers] of Object.entries(stored)) {
    if (answers && Object.keys(answers).length > 0) {
      done.add(ch);
    }
  }
  return done;
}

export function CheckYourself({
  chapterId,
  title = 'Check yourself',
  questions,
  onChapterCompleted,
}: CheckYourselfProps) {
  const [selected, setSelected] = useState<Record<string, string>>(() => {
    return readStored()[chapterId] ?? {};
  });

  useEffect(() => {
    const allCorrect = questions.every((q) => selected[q.id] === q.correctId);
    if (allCorrect) {
      const stored = readStored();
      stored[chapterId] = selected;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
      } catch {
        // Ignore storage quota issues in private browsing
      }
      onChapterCompleted?.(chapterId);
    }
  }, [chapterId, onChapterCompleted, questions, selected]);

  const handleReset = () => {
    setSelected({});
    const stored = readStored();
    delete stored[chapterId];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // ignore
    }
  };

  const correctCount = questions.filter((q) => selected[q.id] === q.correctId).length;

  return (
    <section
      aria-label={title}
      className="my-12 rounded-lg border border-[#DAD6CC] bg-white px-6 py-6"
    >
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EBE8E1] pb-3.5">
        <div>
          <h2 className="font-serif text-xl font-semibold text-[#17191C]">{title}</h2>
          <p className="mt-1 text-sm text-[#525866]">
            Test your mental model before moving to the next topic. Progress is saved locally in your browser.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs tabular-nums text-[#525866]">
            {correctCount} / {questions.length} solved
          </span>
          {Object.keys(selected).length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-xs text-[#525866] hover:text-[#17191C]"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.6} />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="space-y-7">
        {questions.map((q, idx) => {
          const picked = selected[q.id];
          const isCorrect = picked === q.correctId;
          return (
            <div key={q.id}>
              <p className="text-[15px] font-medium leading-relaxed text-[#17191C]">
                <span className="mr-2 font-mono text-xs text-[#757C8A]">Q{idx + 1}.</span>
                {q.prompt}
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2">
                {q.options.map((opt) => {
                  const chosen = picked === opt.id;
                  const rightOption = opt.id === q.correctId;
                  let borderCls = 'border-[#E5E2DC] bg-[#FAF9F6] hover:border-[#BFC4CE]';
                  if (picked) {
                    if (chosen && isCorrect) {
                      borderCls = 'border-[#15803D] bg-[#ECFDF3] text-[#14532D]';
                    } else if (chosen && !isCorrect) {
                      borderCls = 'border-[#DC2626] bg-[#FEF2F2] text-[#7F1D1D]';
                    } else if (rightOption) {
                      borderCls = 'border-[#86EFAC] bg-[#F6FEF9] text-[#14532D]';
                    }
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelected((prev) => ({ ...prev, [q.id]: opt.id }))}
                      className={`flex items-start gap-3 rounded-md border px-3.5 py-2.5 text-left text-[14px] leading-snug transition-colors ${borderCls}`}
                    >
                      <span className="mt-0.5 font-mono text-xs font-semibold uppercase text-[#757C8A]">
                        {opt.id}
                      </span>
                      <span className="flex-1">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {picked && (
                <div
                  className={`mt-3 flex items-start gap-2.5 rounded-md border px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
                    isCorrect
                      ? 'border-[#BBF7D0] bg-[#ECFDF3] text-[#14532D]'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#7F1D1D]'
                  }`}
                >
                  {isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" strokeWidth={1.7} />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" strokeWidth={1.7} />
                  )}
                  <p>{q.explanation}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
