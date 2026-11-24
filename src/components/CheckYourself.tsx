import { useEffect, useState, type ReactNode } from 'react';
import { CheckCircle2, XCircle, RotateCcw } from 'lucide-react';

export interface CheckQuestion {
  id: string;
  prompt: ReactNode;
  options: { id: string; label: ReactNode }[];
  correctId: string;
  explanation: ReactNode;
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
      className="ds-sheet my-12 px-6 py-6"
    >
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3 border-b-[1.5px] border-ds-line pb-4">
        <div>
          <h2 className="font-ds-display text-[22px] font-extrabold text-ds-ink">{title}</h2>
          <p className="mt-1 text-sm text-ds-muted">
            Test your mental model before moving on. Progress is saved locally in your browser.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="ds-badge bg-ds-mint-tint tabular-nums">
            {correctCount} / {questions.length} solved
          </span>
          {Object.keys(selected).length > 0 && (
            <button
              type="button"
              onClick={handleReset}
              className="ds-btn ds-btn-compact"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.8} />
              Reset
            </button>
          )}
        </div>
      </div>

      <div className="space-y-8">
        {questions.map((q, idx) => {
          const picked = selected[q.id];
          const isCorrect = picked === q.correctId;
          return (
            <div key={q.id}>
              <p className="text-[15.5px] font-semibold leading-relaxed text-ds-ink">
                <span className="mr-2 font-ds-mono text-xs font-bold text-ds-muted">Q{idx + 1}.</span>
                {q.prompt}
              </p>

              <div className="mt-3 grid grid-cols-1 gap-2.5">
                {q.options.map((opt) => {
                  const chosen = picked === opt.id;
                  const rightOption = opt.id === q.correctId;
                  let borderCls =
                    'border-ds-line bg-ds-draft text-ds-ink hover:border-ds-ink-line hover:bg-ds-sheet';
                  if (picked) {
                    if (chosen && isCorrect) {
                      borderCls = 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip';
                    } else if (chosen && !isCorrect) {
                      borderCls = 'border-ds-ink-line bg-ds-rose text-ds-ink';
                    } else if (rightOption) {
                      borderCls = 'border-ds-mint-border bg-ds-mint-tint text-ds-ink';
                    }
                  }
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelected((prev) => ({ ...prev, [q.id]: opt.id }))}
                      className={`flex items-start gap-3 rounded-[11px] border-[1.5px] px-4 py-3 text-left text-[14.5px] leading-snug transition-colors ${borderCls}`}
                    >
                      <span className="mt-0.5 font-ds-mono text-xs font-bold uppercase text-ds-muted">
                        {opt.id}
                      </span>
                      <span className="flex-1">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {picked && (
                <div
                  className={`mt-3 flex items-start gap-3 rounded-[12px] border-[1.5px] px-4 py-3 text-[14px] leading-relaxed ${
                    isCorrect
                      ? 'border-ds-mint-border bg-ds-mint-tint text-ds-ink'
                      : 'border-ds-ink-line bg-ds-rose text-ds-ink'
                  }`}
                >
                  {isCorrect ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ds-mint-deep" strokeWidth={2} />
                  ) : (
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#991B1B]" strokeWidth={2} />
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
