import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Check, ChevronDown, Layers, Scale } from 'lucide-react';
import { COURSE_PAGES, COURSE_PARTS, findPageByPath, topicPageCheckId } from '../data/course';
import { TopicIcon } from './course/TopicIcon';

interface TopNavProps {
  completedChapters: Set<string>;
  onOpenGlossary: () => void;
}

export function TopNav({ completedChapters, onOpenGlossary }: TopNavProps) {
  const { pathname } = useLocation();
  const current = findPageByPath(pathname);
  const [menuOpen, setMenuOpen] = useState(false);
  const [browsedPartId, setBrowsedPartId] = useState(COURSE_PARTS[0].id);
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
    if (!menuOpen) setBrowsedPartId(current?.topic.partId ?? COURSE_PARTS[0].id);
    setMenuOpen((v) => !v);
  };

  const browsedPart = COURSE_PARTS.find((p) => p.id === browsedPartId) ?? COURSE_PARTS[0];

  return (
    <header className="sticky top-0 z-40 border-b-[1.5px] border-ds-line bg-ds-canvas/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1420px] items-center justify-between gap-4 px-5 py-3">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ds-ink no-underline transition-opacity hover:opacity-85"
          >
            <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={46} height={46} className="h-[46px] w-[46px] shrink-0" />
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
                  className="absolute left-0 top-full mt-2.5 grid max-h-[calc(100dvh-96px)] w-[min(880px,calc(100vw-270px))] grid-cols-[208px_minmax(0,1fr)] overflow-hidden whitespace-normal rounded-[14px] border-[1.5px] border-ds-ink-line bg-ds-sheet shadow-ds-sheet"
                >
                  {/* Level 1: the parts. They switch on click only, never on hover, so the pointer can take any route to a page link. */}
                  <ul
                    aria-label="Course parts"
                    className="silicon-scroll max-h-[calc(100dvh-99px)] space-y-1 overflow-y-auto border-r-[1.5px] border-ds-line bg-ds-draft p-2.5"
                  >
                    {COURSE_PARTS.map((part) => {
                      const isBrowsed = part.id === browsedPart.id;
                      const isCurrent = part.id === current?.topic.partId;
                      const pageCount = part.topics.reduce((sum, topic) => sum + topic.pages.length, 0);
                      const topicCount = part.topics.length === 1 ? '1 topic' : `${part.topics.length} topics`;
                      return (
                        <li key={part.id}>
                          <button
                            type="button"
                            aria-pressed={isBrowsed}
                            onClick={() => setBrowsedPartId(part.id)}
                            className={`flex w-full items-center gap-2.5 rounded-[10px] border-[1.5px] px-3 py-2 text-left transition-colors ${
                              isBrowsed
                                ? 'border-ds-ink-line bg-ds-sheet shadow-ds-chip'
                                : 'border-transparent hover:bg-ds-sheet'
                            }`}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="block text-[14.5px] font-semibold leading-snug text-ds-ink">
                                {part.title}
                              </span>
                              <span className="mt-0.5 block font-ds-mono text-xs text-ds-muted">
                                {pageCount > 0
                                  ? `${topicCount}, ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`
                                  : `${topicCount}, planned`}
                              </span>
                            </span>
                            {isCurrent && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full border border-ds-ink-line bg-ds-mint-deep"
                                aria-label="You are here"
                              />
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {/* Level 2: every topic of the selected part, with its pages as direct links */}
                  <div className="silicon-scroll flex max-h-[calc(100dvh-99px)] min-h-[440px] flex-col overflow-y-auto p-4">
                    <div className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                      {browsedPart.title} / {browsedPart.topics.length === 1 ? '1 topic' : `${browsedPart.topics.length} topics`}
                    </div>
                    <p className="mt-1 text-[13.5px] leading-relaxed text-ds-muted">{browsedPart.summary}</p>

                    <ul className="mt-3.5 columns-2 gap-x-5">
                      {browsedPart.topics.map((topic) => (
                        <li key={topic.id} className="break-inside-avoid pb-4">
                          <div className="flex items-center gap-2">
                            <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-muted">
                              {topic.number}
                            </span>
                            <TopicIcon
                              topicId={topic.id}
                              size={20}
                              className={`shrink-0 ${topic.status === 'ready' ? 'text-ds-ink' : 'text-ds-muted'}`}
                            />
                            <span className="min-w-0 flex-1 font-ds-display text-[15.5px] font-bold leading-snug text-ds-ink">
                              {topic.shortTitle}
                            </span>
                            {topic.status === 'planned' && (
                              <span className="shrink-0 font-ds-mono text-xs font-semibold text-ds-muted">Planned</span>
                            )}
                          </div>

                          {topic.status === 'ready' ? (
                            <>
                              <ol className="mt-2 space-y-1">
                                {topic.pages.map((pg, i) => {
                                  const active = pathname === pg.path;
                                  const solved = completedChapters.has(topicPageCheckId(topic.id, pg.slug));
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
                              </ol>
                              {topic.plannedPages && (
                                <p className="mt-2 px-3 text-[13px] leading-relaxed text-ds-muted">
                                  Planned next: {topic.plannedPages.join('; ')}
                                </p>
                              )}
                            </>
                          ) : (
                            <>
                              <ul className="mt-2 space-y-1 border-l-[1.5px] border-dashed border-ds-line pl-3 text-[13.5px] leading-snug text-ds-muted">
                                {(topic.plannedPages ?? []).map((name) => (
                                  <li key={name}>{name}</li>
                                ))}
                              </ul>
                              {topic.related && (
                                <p className="mt-2 pl-3 text-[13.5px] text-ds-muted">
                                  Available now:{' '}
                                  {topic.related.map((rel, i) => (
                                    <span key={rel.path}>
                                      {i > 0 && ', '}
                                      <Link to={rel.path} className="font-semibold text-ds-mint-deep underline">
                                        {rel.label}
                                      </Link>
                                    </span>
                                  ))}
                                </p>
                              )}
                            </>
                          )}
                        </li>
                      ))}
                    </ul>

                    <div className="mt-auto border-t-[1.5px] border-ds-line pt-3">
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
