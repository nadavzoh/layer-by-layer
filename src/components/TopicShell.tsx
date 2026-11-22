import { useEffect, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import {
  pageNeighbors,
  rememberLastPage,
  topicPageCheckId,
  type CoursePage,
  type CourseTopic,
} from '../data/course';

export { topicPageCheckId };

interface TopicShellProps {
  topic: CourseTopic;
  page: CoursePage;
  /** Lead paragraph under the page title */
  lead?: ReactNode;
  completedChapters: Set<string>;
  children: ReactNode;
}

/**
 * Shell shared by every course page: a page rail for the topic, the page
 * title, and previous / next links that continue across topic boundaries.
 */
export function TopicShell({ topic, page, lead, completedChapters, children }: TopicShellProps) {
  const { prev, next, skipped } = pageNeighbors(page.path);

  useEffect(() => {
    rememberLastPage(page.path);
  }, [page.path]);

  const prevLabel = prev
    ? prev.topic.id === topic.id
      ? prev.page.label
      : `${prev.topic.shortTitle}: ${prev.page.label}`
    : 'Course Map';
  const nextCrossesTopic = next ? next.topic.id !== topic.id : false;

  return (
    <article className="mx-auto max-w-[1420px] px-5 pb-24 pt-8">
      <nav aria-label={`${topic.title} pages`} className="flex flex-wrap items-center gap-3">
        <Link to="/" className="ds-btn ds-btn-compact no-underline">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Course Map</span>
        </Link>

        <ol className="flex min-w-0 flex-1 flex-wrap items-stretch gap-1.5 rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-1.5">
          <li className="flex items-center px-2.5 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
            {topic.partTitle} / {topic.number} {topic.shortTitle}
          </li>
          {topic.pages.map((p, i) => {
            const active = p.slug === page.slug;
            const done = completedChapters.has(topicPageCheckId(topic.id, p.slug));
            return (
              <li key={p.slug} className="flex">
                <Link
                  to={p.path}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold no-underline transition-colors ${
                    active
                      ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                      : 'border-transparent text-ds-muted hover:bg-ds-draft hover:text-ds-ink'
                  }`}
                >
                  <span className="tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  <span>{p.label}</span>
                  {done && <Check className="h-3.5 w-3.5 text-ds-mint-deep" strokeWidth={2.6} aria-label="Completed" />}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <header className="mt-8 max-w-3xl">
        <h1 className="font-ds-display text-4xl font-extrabold tracking-tight text-ds-ink sm:text-[42px] sm:leading-[1.12]">
          {page.title}
        </h1>
        {lead && <div className="prose-measure mt-4 text-[17px] leading-[1.65] text-ds-ink-body">{lead}</div>}
      </header>

      {children}

      <footer className="mt-14 border-t-[1.5px] border-ds-line pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link to={prev ? prev.page.path : '/'} className="ds-btn ds-btn-compact no-underline">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
            <span>{prevLabel}</span>
          </Link>
          {next ? (
            <Link to={next.page.path} className="ds-btn ds-btn-primary no-underline">
              <span>
                {nextCrossesTopic
                  ? `Next topic: ${next.topic.shortTitle}`
                  : `Next: ${next.page.label}`}
              </span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          ) : (
            <Link to="/" className="ds-btn ds-btn-primary no-underline">
              <span>Back to the Course Map</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          )}
        </div>
        {skipped.length > 0 && (
          <p className="mt-3 text-right text-[13.5px] text-ds-muted">
            Not written yet, so skipped for now: {skipped.map((t) => t.title).join(', ')}.
          </p>
        )}
      </footer>
    </article>
  );
}
