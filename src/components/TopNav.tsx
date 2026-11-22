import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Check, ChevronDown, ChevronRight, Layers, Scale } from 'lucide-react';
import {
  COURSE_PAGES,
  COURSE_PARTS,
  COURSE_TOPICS,
  findPageByPath,
  topicPageCheckId,
  type CoursePart,
} from '../data/course';

/** Parts split into two columns of roughly equal height for the Topics menu. */
const PART_COLUMNS: CoursePart[][] = (() => {
  const rows = (part: CoursePart) => part.topics.length + 1;
  const total = COURSE_PARTS.reduce((sum, part) => sum + rows(part), 0);
  let filled = 0;
  let split = 0;
  for (const part of COURSE_PARTS) {
    if (filled + rows(part) / 2 > total / 2) break;
    filled += rows(part);
    split += 1;
  }
  return [COURSE_PARTS.slice(0, split), COURSE_PARTS.slice(split)];
})();

interface TopNavProps {
  completedChapters: Set<string>;
  onOpenGlossary: () => void;
}

export function TopNav({ completedChapters, onOpenGlossary }: TopNavProps) {
  const { pathname } = useLocation();
  const current = findPageByPath(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const [browsedTopicId, setBrowsedTopicId] = useState(COURSE_TOPICS[0].id);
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleMenu = () => {
    if (!menuOpen) setBrowsedTopicId(current?.topic.id ?? COURSE_TOPICS[0].id);
    setMenuOpen((v) => !v);
  };

  const browsed = COURSE_TOPICS.find((t) => t.id === browsedTopicId) ?? COURSE_TOPICS[0];

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-ds-line bg-ds-canvas/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1420px] items-center justify-between gap-4 px-5 py-3">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ds-ink no-underline transition-opacity hover:opacity-85"
          >
            <img src="/favicon.svg" alt="" width={46} height={46} className="h-[46px] w-[46px] shrink-0" />
            <span className="whitespace-nowrap font-ds-display text-[19px] font-extrabold tracking-tight text-ds-ink">
              Layer by Layer
            </span>
          </Link>

          <nav
            className="relative hidden items-center gap-1.5 whitespace-nowrap rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-2.5 py-2 md:flex"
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
              Course Map
            </Link>

            <span className="px-0.5 font-ds-mono text-xs text-ds-sep" aria-hidden="true">/</span>

            {/* The menu panel is positioned against the nav bar, so it never runs off a narrow screen */}
            <div ref={menuRef}>
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-controls="topics-menu"
                onClick={toggleMenu}
                className={`inline-flex items-center gap-1.5 rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-semibold transition-colors ${
                  current
                    ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                    : 'border-transparent text-ds-muted hover:bg-ds-draft hover:text-ds-ink'
                }`}
              >
                {current ? (
                  <>
                    {/* The page label joins the topic name only where the bar has room for it */}
                    <span className="xl:hidden">{current.topic.shortTitle}</span>
                    <span className="hidden xl:inline">
                      {current.topic.shortTitle}: {current.page.label}
                    </span>
                  </>
                ) : (
                  <span>Topics</span>
                )}
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={2} />
              </button>

              {menuOpen && (
                <div
                  id="topics-menu"
                  className="absolute left-0 top-full mt-2.5 grid whitespace-normal max-h-[calc(100dvh-96px)] w-[min(860px,calc(100vw-270px))] grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] overflow-hidden rounded-[14px] border-[1.5px] border-ds-ink-line bg-ds-sheet shadow-ds-sheet"
                >
                  {/* Level 1: parts and their topics, in two columns so the whole course fits without scrolling */}
                  <div className="silicon-scroll col-span-2 grid max-h-[calc(100dvh-99px)] grid-cols-2 gap-x-2 overflow-y-auto border-r-[1.5px] border-ds-line bg-ds-draft p-2.5">
                    {PART_COLUMNS.map((column, colIdx) => (
                      <div key={colIdx}>
                        {column.map((part, partIdx) => (
                          <div key={part.id} className={partIdx > 0 ? 'mt-2' : ''}>
                            <div className="px-3 pb-1 pt-1.5 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                              {part.title}
                            </div>
                            <ul className="space-y-0.5">
                              {part.topics.map((topic) => {
                                const isBrowsed = topic.id === browsed.id;
                                const isCurrent = topic.id === current?.topic.id;
                                const planned = topic.status === 'planned';
                                return (
                                  <li key={topic.id}>
                                    <button
                                      type="button"
                                      aria-pressed={isBrowsed}
                                      onMouseEnter={() => setBrowsedTopicId(topic.id)}
                                      onFocus={() => setBrowsedTopicId(topic.id)}
                                      onClick={() => setBrowsedTopicId(topic.id)}
                                      className={`flex w-full items-center gap-2.5 rounded-[9px] border-[1.5px] px-3 py-2 text-left text-[13.5px] transition-colors ${
                                        isBrowsed
                                          ? 'border-ds-ink-line bg-ds-sheet font-semibold text-ds-ink'
                                          : 'border-transparent text-ds-ink hover:bg-ds-sheet'
                                      }`}
                                    >
                                      <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-muted">
                                        {topic.number}
                                      </span>
                                      <span className={`min-w-0 flex-1 truncate ${planned ? 'text-ds-muted' : ''}`}>
                                        {topic.shortTitle}
                                      </span>
                                      {isCurrent && (
                                        <span
                                          className="h-2 w-2 shrink-0 rounded-full border border-ds-ink-line bg-ds-mint-deep"
                                          aria-label="You are here"
                                        />
                                      )}
                                      <ChevronRight
                                        className={`h-3.5 w-3.5 shrink-0 ${isBrowsed ? 'text-ds-ink' : 'text-ds-sep'}`}
                                        strokeWidth={2}
                                      />
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>

                  {/* Level 2: the pages of the topic being browsed */}
                  <div className="silicon-scroll flex max-h-[calc(100dvh-99px)] flex-col overflow-y-auto p-4">
                    <div className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                      {browsed.partTitle} / Topic {browsed.number}
                    </div>
                    <div className="mt-1 font-ds-display text-[18px] font-bold leading-snug text-ds-ink">
                      {browsed.title}
                    </div>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-ds-muted">{browsed.question}</p>

                    {browsed.status === 'ready' ? (
                      <ol className="mt-3 space-y-1">
                        {browsed.pages.map((pg, i) => {
                          const active = pathname === pg.path;
                          const solved = completedChapters.has(topicPageCheckId(browsed.id, pg.slug));
                          return (
                            <li key={pg.slug}>
                              <Link
                                to={pg.path}
                                aria-current={active ? 'page' : undefined}
                                className={`flex items-center gap-2.5 rounded-[9px] border-[1.5px] px-3 py-2 text-[13.5px] no-underline transition-colors ${
                                  active
                                    ? 'border-ds-ink-line bg-ds-mint font-semibold text-ds-ink'
                                    : 'border-ds-line text-ds-ink hover:border-ds-ink-line hover:bg-ds-mint-tint'
                                }`}
                              >
                                <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-muted">
                                  {String(i + 1).padStart(2, '0')}
                                </span>
                                <span className="min-w-0 flex-1 truncate">{pg.label}</span>
                                {solved && (
                                  <Check className="h-3.5 w-3.5 shrink-0 text-ds-mint-deep" strokeWidth={2.6} aria-label="Completed" />
                                )}
                                <span className="shrink-0 font-ds-mono text-xs text-ds-muted">{pg.minutes} min</span>
                              </Link>
                            </li>
                          );
                        })}
                        {browsed.plannedPages && (
                          <li className="px-3 pt-2 text-[13px] leading-relaxed text-ds-muted">
                            Planned next: {browsed.plannedPages.join('; ')}
                          </li>
                        )}
                      </ol>
                    ) : (
                      <div className="mt-3 rounded-[11px] border-[1.5px] border-dashed border-ds-line px-3.5 py-3">
                        <div className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                          Planned, not yet written
                        </div>
                        <ul className="mt-2 space-y-1 text-[13.5px] text-ds-muted">
                          {(browsed.plannedPages ?? []).map((name) => (
                            <li key={name}>{name}</li>
                          ))}
                        </ul>
                        {browsed.related && (
                          <p className="mt-2.5 text-[13.5px] text-ds-muted">
                            Available now:{' '}
                            {browsed.related.map((rel, i) => (
                              <span key={rel.path}>
                                {i > 0 && ', '}
                                <Link to={rel.path} className="font-semibold text-ds-mint-deep underline">
                                  {rel.label}
                                </Link>
                              </span>
                            ))}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="mt-auto pt-4">
                      <Link
                        to="/reference"
                        className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ds-mint-deep underline"
                      >
                        Reference: specimens and surrounding disciplines
                      </Link>
                    </div>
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
            to={COURSE_PAGES[0].page.path}
            className="rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-mint px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink md:hidden"
          >
            Start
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
