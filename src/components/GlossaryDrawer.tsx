import { useMemo, useState } from 'react';
import { X, Search } from 'lucide-react';
import { GLOSSARY_ENTRIES } from '../data/curriculum';

interface GlossaryDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function GlossaryDrawer({ open, onClose }: GlossaryDrawerProps) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOSSARY_ENTRIES;
    return GLOSSARY_ENTRIES.filter(
      (e) =>
        e.term.toLowerCase().includes(q) ||
        e.definition.toLowerCase().includes(q) ||
        (e.avoid && e.avoid.toLowerCase().includes(q))
    );
  }, [query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Domain Glossary">
      <div
        className="fixed inset-0 bg-[#18211C]/40 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l-[1.5px] border-ds-ink-line bg-ds-canvas shadow-2xl">
        <div className="flex items-center justify-between border-b-[1.5px] border-ds-line bg-ds-sheet px-5 py-4">
          <div>
            <h2 className="font-ds-display text-lg font-extrabold text-ds-ink">Domain Glossary</h2>
            <p className="text-xs text-ds-muted">Canonical vocabulary synced with CONTEXT.md</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close glossary"
            className="rounded-[9px] border-[1.5px] border-ds-line bg-ds-draft p-2 text-ds-ink transition-colors hover:border-ds-ink-line hover:bg-ds-mint"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="border-b-[1.5px] border-ds-line bg-ds-canvas px-5 py-3.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-ds-muted" strokeWidth={1.8} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter terms (for example slack, SPEF, physical)..."
              className="w-full rounded-[11px] border-[1.5px] border-ds-ink-line bg-ds-sheet py-2.5 pl-10 pr-3.5 text-sm text-ds-ink placeholder:text-ds-muted focus:outline-none focus:ring-2 focus:ring-ds-mint-deep"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-ds-muted">
              No glossary entries match &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <dl className="space-y-3">
              {filtered.map((entry) => (
                <div
                  key={entry.term}
                  className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-4"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="font-ds-display text-[16px] font-bold text-ds-ink">
                      {entry.term}
                      {entry.shortForm && (
                        <span className="ml-1.5 font-ds-sans text-xs font-medium text-ds-muted">
                          ({entry.shortForm})
                        </span>
                      )}
                    </dt>
                    <span className="shrink-0 rounded-[6px] border border-ds-line bg-ds-draft px-2.5 py-1 font-ds-mono text-xs font-semibold text-ds-muted">
                      {entry.category === 'Project Vocabulary' ? 'Canonical' : 'EDA'}
                    </span>
                  </div>
                  <dd className="mt-1.5 text-[14px] leading-relaxed text-ds-ink-body">
                    {entry.definition}
                  </dd>
                  {entry.avoid && (
                    <dd className="mt-2 rounded-[8px] border border-ds-ink-line/20 bg-ds-rose/60 px-3 py-1.5 text-xs text-ds-ink">
                      <span className="font-semibold">Avoid:</span> {entry.avoid}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </div>
  );
}
