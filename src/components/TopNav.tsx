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
    <header className="sticky top-0 z-40 h-14 border-b border-[#E5E2DC] bg-[#FAF9F6]/95 backdrop-blur-xs">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-5">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-[#17191C] no-underline hover:opacity-85"
          >
            {/* Authored geometric silicon-stack mark */}
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 3L21 7.8L12 12.6L3 7.8L12 3Z" fill="#1D5BFF" />
              <path d="M3 12L12 16.8L21 12" stroke="#17191C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M3 16.2L12 21L21 16.2" stroke="#757C8A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-serif text-[17px] font-semibold tracking-tight">
              Layer by Layer
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
            <Link
              to="/"
              className={`rounded-md px-2.5 py-1.5 text-[13.5px] transition-colors ${
                pathname === '/'
                  ? 'bg-[#EAE7DF] font-medium text-[#17191C]'
                  : 'text-[#525866] hover:bg-[#F3F1EC] hover:text-[#17191C]'
              }`}
            >
              Lifecycle Map
            </Link>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13.5px] transition-colors ${
                  currentChapter
                    ? 'bg-[#EAE7DF] font-medium text-[#17191C]'
                    : 'text-[#525866] hover:bg-[#F3F1EC] hover:text-[#17191C]'
                }`}
              >
                <span>{currentChapter ? currentChapter.shortTitle : 'Chapters'}</span>
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>

              {menuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-80 rounded-lg border border-[#DAD6CC] bg-white p-1.5 shadow-xl">
                  <div className="px-2.5 py-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#757C8A]">
                    Signoff & Extraction Deep Dives
                  </div>
                  {CHAPTERS.map((ch) => {
                    const active = pathname === ch.path;
                    const solved = completedChapters.has(ch.id);
                    return (
                      <Link
                        key={ch.id}
                        to={ch.path}
                        className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-2 text-[13.5px] transition-colors ${
                          active
                            ? 'bg-[#EDF2FF] font-medium text-[#1D5BFF]'
                            : 'text-[#17191C] hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              solved
                                ? 'border-[#15803D] bg-[#15803D] text-white'
                                : ch.ready
                                  ? 'border-[#1D5BFF]/40 bg-[#EDF2FF]'
                                  : 'border-[#DFDCD4] bg-[#F3F1EC]'
                            }`}
                          >
                            {solved && <Check className="h-2.5 w-2.5" strokeWidth={2.5} />}
                          </span>
                          <span className="truncate">{ch.shortTitle}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[10.5px] text-[#757C8A]">
                          {ch.ready ? 'Ready' : 'Queued'}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <Link
              to="/explorer"
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13.5px] transition-colors ${
                pathname === '/explorer'
                  ? 'bg-[#EAE7DF] font-medium text-[#17191C]'
                  : 'text-[#525866] hover:bg-[#F3F1EC] hover:text-[#17191C]'
              }`}
            >
              <Layers className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Silicon Explorer</span>
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/chapter/timing"
            className="rounded-md px-2 py-1 text-xs font-medium text-[#1D5BFF] hover:bg-[#EDF2FF] md:hidden"
          >
            Timing
          </Link>
          <Link
            to="/explorer"
            className="rounded-md px-2 py-1 text-xs font-medium text-[#525866] hover:bg-[#F3F1EC] md:hidden"
          >
            3D
          </Link>

          <button
            type="button"
            onClick={onOpenGlossary}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DFDCD4] bg-white px-2.5 py-1.5 text-[13px] font-medium text-[#17191C] transition-colors hover:border-[#BFC4CE] hover:bg-[#FAF9F6]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#525866]" strokeWidth={1.7} />
            <span>Glossary</span>
          </button>

          <Link
            to="/licenses"
            title="Open-source licenses and provenance"
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] transition-colors ${
              pathname === '/licenses'
                ? 'bg-[#EAE7DF] font-medium text-[#17191C]'
                : 'text-[#525866] hover:bg-[#F3F1EC] hover:text-[#17191C]'
            }`}
          >
            <Scale className="h-3.5 w-3.5" strokeWidth={1.7} />
            <span className="hidden sm:inline">Licenses</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
