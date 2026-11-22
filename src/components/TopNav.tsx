import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, ChevronDown, Layers, Scale, Check } from 'lucide-react';
import { CHAPTERS } from '../data/curriculum';

interface TopNavProps {
  completedChapters: Set<string>;
  onOpenGlossary: () => void;
}

export function TopNav({ completedChapters, onOpenGlossary }: TopNavProps) {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const currentChapter = CHAPTERS.find((c) => pathname === c.path);

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-ds-line bg-ds-canvas/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1420px] items-center justify-between gap-4 px-5 py-3">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ds-ink no-underline transition-opacity hover:opacity-85"
          >
            <span className="inline-flex items-center justify-center rounded-[9px] bg-ds-ink px-3 py-2 font-ds-mono text-xs font-bold leading-none text-ds-mint">
              Si
            </span>
            <span className="font-ds-display text-[19px] font-extrabold tracking-tight text-ds-ink">
              Layer by Layer
            </span>
          </Link>

          <nav
            className="hidden items-center gap-1.5 rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-2.5 py-2 md:flex"
            aria-label="Primary navigation"
          >
            <Link
              to="/"
              className={`rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-semibold transition-colors ${
                pathname === '/'
                  ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                  : 'border-transparent text-ds-muted hover:bg-ds-draft hover:text-ds-ink'
              }`}
            >
              Lifecycle Map
            </Link>

            <span className="px-0.5 font-ds-mono text-xs text-ds-sep" aria-hidden="true">/</span>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-semibold transition-colors ${
                  currentChapter
                    ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                    : 'border-transparent text-ds-muted hover:bg-ds-draft hover:text-ds-ink'
                }`}
              >
                <span>{currentChapter ? currentChapter.shortTitle : 'Signoff Chapters'}</span>
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
              </button>

              {menuOpen && (
                <div className="absolute left-0 top-full mt-2.5 w-80 rounded-[14px] border-[1.5px] border-ds-ink-line bg-ds-sheet p-2.5 shadow-ds-sheet">
                  <div className="px-3 py-2 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                    Signoff &amp; Extraction Chapters
                  </div>
                  <div className="mt-1 space-y-1">
                    {CHAPTERS.map((ch) => {
                      const active = pathname === ch.path;
                      const solved = completedChapters.has(ch.id);
                      return (
                        <Link
                          key={ch.id}
                          to={ch.path}
                          className={`flex items-center justify-between gap-2 rounded-[9px] border-[1.5px] px-3 py-2 text-[13.5px] transition-colors ${
                            active
                              ? 'border-ds-ink-line bg-ds-mint font-semibold text-ds-ink'
                              : 'border-transparent text-ds-ink hover:bg-ds-draft'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
                                solved
                                  ? 'border-ds-ink-line bg-ds-mint-deep text-white'
                                  : ch.ready
                                    ? 'border-ds-ink-line bg-ds-mint-tint'
                                    : 'border-ds-line bg-ds-draft'
                              }`}
                            >
                              {solved && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                            </span>
                            <span className="truncate">{ch.shortTitle}</span>
                          </div>
                          <span className="shrink-0 font-ds-mono text-xs text-ds-muted">
                            {ch.ready ? 'Ready' : 'Queued'}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <span className="px-0.5 font-ds-mono text-xs text-ds-sep" aria-hidden="true">/</span>

            <Link
              to="/explorer"
              className={`inline-flex items-center gap-1.5 rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-semibold transition-colors ${
                pathname === '/explorer'
                  ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                  : 'border-transparent text-ds-muted hover:bg-ds-draft hover:text-ds-ink'
              }`}
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.9} />
              <span>Silicon Explorer</span>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/chapter/timing"
            className="rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-mint px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink md:hidden"
          >
            Timing
          </Link>
          <Link
            to="/explorer"
            className="rounded-[9px] border-[1.5px] border-ds-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-semibold text-ds-ink md:hidden"
          >
            3D
          </Link>

          <button
            type="button"
            onClick={onOpenGlossary}
            className="ds-btn ds-btn-compact"
          >
            <BookOpen className="h-3.5 w-3.5 text-ds-ink" strokeWidth={1.9} />
            <span>Glossary</span>
          </button>

          <Link
            to="/licenses"
            title="Open-source licenses and provenance"
            className={`inline-flex items-center gap-1.5 rounded-[9px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-semibold transition-colors ${
              pathname === '/licenses'
                ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
            }`}
          >
            <Scale className="h-3.5 w-3.5" strokeWidth={1.9} />
            <span className="hidden sm:inline">Licenses</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
