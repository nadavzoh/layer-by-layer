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
        className="fixed inset-0 bg-[#0B0F17]/35 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#DAD6CC] bg-[#FAF9F6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#E5E2DC] bg-white px-5 py-4">
          <div>
            <h2 className="font-serif text-lg font-semibold text-[#17191C]">Domain Glossary</h2>
            <p className="text-xs text-[#525866]">Canonical vocabulary synced with CONTEXT.md</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close glossary"
            className="rounded-md p-1.5 text-[#525866] hover:bg-[#F3F1EC] hover:text-[#17191C]"
          >
            <X className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>

        <div className="border-b border-[#E5E2DC] bg-[#FAF9F6] px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#757C8A]" strokeWidth={1.6} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter terms (for example slack, SPEF, physical)..."
              className="w-full rounded-md border border-[#DFDCD4] bg-white py-2 pl-9 pr-3 text-sm text-[#17191C] placeholder:text-[#757C8A] focus:border-[#1D5BFF] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#757C8A]">
              No glossary entries match "{query}".
            </p>
          ) : (
            <dl className="divide-y divide-[#E5E2DC]">
              {filtered.map((entry) => (
                <div key={entry.term} className="py-3.5 first:pt-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <dt className="font-serif text-[15.5px] font-semibold text-[#17191C]">
                      {entry.term}
                      {entry.shortForm && (
                        <span className="ml-1.5 font-sans text-xs font-normal text-[#525866]">
                          ({entry.shortForm})
                        </span>
                      )}
                    </dt>
                    <span className="shrink-0 font-mono text-[10.5px] text-[#757C8A]">
                      {entry.category === 'Project Vocabulary' ? 'Canonical' : 'EDA'}
                    </span>
                  </div>
                  <dd className="mt-1 text-[13.5px] leading-relaxed text-[#525866]">
                    {entry.definition}
                  </dd>
                  {entry.avoid && (
                    <dd className="mt-1.5 text-[12px] text-[#9A3412]">
                      <span className="font-medium">Avoid:</span> {entry.avoid}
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
