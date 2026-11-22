import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { CoursePage, CourseTopic } from '../data/course';

interface TopicShellProps {
  topic: CourseTopic;
  page: CoursePage;
  /** Lead paragraph under the page title */
  lead: ReactNode;
  completedChapters: Set<string>;
  /** Where the last page of a topic hands off to */
  nextTopic?: { label: string; path: string };
  children: ReactNode;
}

/** Storage and completion id for a topic page's self-check. */
export function topicPageCheckId(topicId: string, slug: string): string {
  return `${topicId}-${slug}`;
}

/**
 * Shell for a short page inside a multi-page topic: a numbered page rail,
 * the page title, and previous / next links at the foot.
 */
export function TopicShell({ topic, page, lead, completedChapters, nextTopic, children }: TopicShellProps) {
  const idx = topic.pages.findIndex((p) => p.slug === page.slug);
  const prev = idx > 0 ? topic.pages[idx - 1] : undefined;
  const next = idx < topic.pages.length - 1 ? topic.pages[idx + 1] : undefined;

  return (
    <article className="mx-auto max-w-[1420px] px-5 pb-24 pt-8">
      <nav aria-label={`${topic.title} pages`} className="flex flex-wrap items-center gap-3">
        <Link to="/" className="ds-btn ds-btn-compact no-underline">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          <span>Course Map</span>
        </Link>

        <ol className="flex min-w-0 flex-1 flex-wrap items-stretch gap-1.5 rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-1.5">
          <li className="flex items-center px-2.5 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
            Topic {topic.number} / {topic.title}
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
        <div className="prose-measure mt-4 text-[17px] leading-[1.65] text-ds-ink-body">{lead}</div>
      </header>

      {children}

      <footer className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t-[1.5px] border-ds-line pt-8">
        {prev ? (
          <Link to={prev.path} className="ds-btn ds-btn-compact no-underline">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
            <span>{prev.label}</span>
          </Link>
        ) : (
          <Link to="/" className="ds-btn ds-btn-compact no-underline">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Course Map</span>
          </Link>
        )}
        {next ? (
          <Link to={next.path} className="ds-btn ds-btn-primary no-underline">
            <span>Next: {next.label}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        ) : nextTopic ? (
          <Link to={nextTopic.path} className="ds-btn ds-btn-primary no-underline">
            <span>{nextTopic.label}</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        ) : null}
      </footer>
    </article>
  );
}
