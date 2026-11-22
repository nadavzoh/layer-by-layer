import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Layers } from 'lucide-react';
import { LayerStackIllustration } from '../components/LayerStackIllustration';
import { TopicIcon } from '../components/course/TopicIcon';
import {
  COURSE_PAGES,
  COURSE_PARTS,
  COURSE_TOPICS,
  readLastPage,
  topicPageCheckId,
  type CourseTopic,
} from '../data/course';

interface HomePageProps {
  completedChapters: Set<string>;
}

const SIDE_LINKS = [
  {
    path: '/explorer',
    title: 'Silicon Explorer',
    detail: 'Inspect all three specimens in 2D and 3D, layer by layer and net by net.',
  },
  {
    path: '/reference',
    title: 'Reference',
    detail: 'The three SKY130 specimens every lab measures, and the disciplines that sit beside the course.',
  },
  {
    path: '/licenses',
    title: 'Licenses & Provenance',
    detail: 'Where every design, model, tool, and dataset on this site comes from.',
  },
];

function TopicRow({ topic, completedChapters }: { topic: CourseTopic; completedChapters: Set<string> }) {
  const ready = topic.status === 'ready';
  const minutes = topic.pages.reduce((sum, p) => sum + p.minutes, 0);

  return (
    <li className="grid grid-cols-1 gap-x-8 gap-y-3 px-5 py-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)]">
      <div className="grid min-w-0 grid-cols-[22px_44px_minmax(0,1fr)] gap-x-3">
        <span className="pt-[12px] font-ds-mono text-[13px] font-bold tabular-nums text-ds-muted">{topic.number}</span>
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-[12px] border-[1.5px] ${
            ready
              ? 'border-ds-ink-line bg-ds-mint-tint text-ds-ink'
              : 'border-dashed border-ds-line bg-ds-draft text-ds-muted'
          }`}
        >
          <TopicIcon topicId={topic.id} size={24} />
        </span>
        <div className="min-w-0">
          <h4 className="font-ds-display text-[18px] font-bold leading-snug text-ds-ink">
            {ready ? (
              <Link to={topic.pages[0].path} className="text-ds-ink no-underline hover:text-ds-mint-deep hover:underline">
                {topic.title}
              </Link>
            ) : (
              topic.title
            )}
          </h4>
          <p className="mt-1 text-[14px] leading-relaxed text-ds-muted">{topic.question}</p>
        </div>
      </div>

      {ready ? (
        <div className="min-w-0">
          <ul className="flex flex-wrap gap-1.5">
            {topic.pages.map((pg, i) => {
              const done = completedChapters.has(topicPageCheckId(topic.id, pg.slug));
              return (
                <li key={pg.slug}>
                  <Link
                    to={pg.path}
                    title={pg.summary}
                    className="inline-flex items-center gap-2 rounded-[9px] border-[1.5px] border-ds-line bg-ds-sheet px-3 py-2 text-[13.5px] font-semibold text-ds-ink no-underline transition-colors hover:border-ds-ink-line hover:bg-ds-mint-tint"
                  >
                    <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-muted">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span>{pg.label}</span>
                    {done && <Check className="h-3.5 w-3.5 text-ds-mint-deep" strokeWidth={2.6} aria-label="Completed" />}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 font-ds-mono text-xs font-semibold text-ds-muted">
            {topic.pages.length} {topic.pages.length === 1 ? 'page' : 'pages'}, about {minutes} min
          </p>
          {topic.plannedPages && (
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ds-muted">
              Planned next: {topic.plannedPages.join('; ')}
            </p>
          )}
        </div>
      ) : (
        <div className="flex min-w-0 items-start gap-3 text-[14px] leading-relaxed text-ds-muted">
          <span className="ds-badge shrink-0 !border-ds-line bg-ds-draft !text-ds-muted">Planned</span>
          <div className="min-w-0 pt-[3px]">
            <p>{(topic.plannedPages ?? []).join('; ')}</p>
            {topic.related && (
              <p className="mt-1.5">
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
          </div>
        </div>
      )}
    </li>
  );
}

export function HomePage({ completedChapters }: HomePageProps) {
  /* Read once on mount: the last course page opened in this browser, if any */
  const [lastPage] = useState(() => readLastPage());
  const firstPage = COURSE_PAGES[0];
  const readyTopics = COURSE_TOPICS.filter((t) => t.status === 'ready').length;

  return (
    <main className="mx-auto max-w-[1420px] px-5 pb-24 pt-10">
      <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)]">
        <div className="max-w-3xl">
          <h1 className="font-ds-display text-4xl font-extrabold tracking-tight text-ds-ink sm:text-[46px] sm:leading-[1.08]">
            From One Transistor to Fabricated Silicon
          </h1>
          <p className="prose-measure mt-4 text-[17px] leading-[1.65] text-ds-ink-body">
            A visual, interactive guide to how digital chips are designed, from the first switch up through
            logic, layout, and signoff. Every curve, netlist, parasitic network, timing report, and 3D metal
            layer here comes from real open-source SkyWater SKY130 runs, one topic at a time.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {lastPage ? (
              <Link to={lastPage.page.path} className="ds-btn ds-btn-primary no-underline">
                <span>
                  Continue: {lastPage.topic.shortTitle}, {lastPage.page.label}
                </span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            ) : (
              <Link to={firstPage.page.path} className="ds-btn ds-btn-primary no-underline">
                <span>Start: {firstPage.page.title}</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            )}
            <Link to="/explorer" className="ds-btn no-underline">
              <Layers className="h-4 w-4 text-ds-mint-deep" strokeWidth={2} />
              <span>Open 2D / 3D Silicon Explorer</span>
            </Link>
          </div>

          {lastPage && (
            <p className="mt-3 text-[13.5px] text-ds-muted">
              The last page you opened in this browser. To start over, begin with{' '}
              <Link to={firstPage.page.path} className="font-semibold text-ds-mint-deep underline">
                {firstPage.page.title}
              </Link>
              .
            </p>
          )}
        </div>

        <figure className="ds-sheet m-0 hidden overflow-hidden p-3 lg:block">
          <LayerStackIllustration />
          <figcaption className="border-t-[1.5px] border-ds-line px-2 pb-1 pt-2.5 text-[13px] leading-snug text-ds-muted">
            A chip is built layer by layer: transistors in the silicon, then five levels of metal wiring that
            grow wider toward the top. Simplified and not to scale.
          </figcaption>
        </figure>
      </div>

      <section className="mt-14" aria-labelledby="course-index-heading">
        <div className="max-w-3xl">
          <h2 id="course-index-heading" className="font-ds-display text-[30px] font-extrabold text-ds-ink">
            The Course
          </h2>
          <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
            Written for engineers from outside chip design. It assumes basic electricity (voltage, current,
            resistance, capacitance) and Boolean logic, and nothing else. {COURSE_TOPICS.length} topics in{' '}
            {COURSE_PARTS.length} parts follow the order a design is built, and each page answers one question
            with one lab. {COURSE_PAGES.length} pages across {readyTopics} topics are written; topics marked
            Planned are not yet.
          </p>
        </div>

        <div className="ds-sheet mt-6 overflow-hidden">
          {COURSE_PARTS.map((part, partIdx) => (
            <div
              key={part.id}
              className={`grid grid-cols-1 md:grid-cols-[210px_minmax(0,1fr)] ${
                partIdx > 0 ? 'border-t-[1.5px] border-ds-ink-line' : ''
              }`}
            >
              <div className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-4 md:border-b-0 md:border-r-[1.5px]">
                <h3 className="font-ds-display text-[19px] font-extrabold text-ds-ink">{part.title}</h3>
                <p className="mt-1 text-[13.5px] leading-snug text-ds-muted">{part.summary}</p>
              </div>
              <ul className="divide-y-[1.5px] divide-ds-line">
                {part.topics.map((topic) => (
                  <TopicRow key={topic.id} topic={topic} completedChapters={completedChapters} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="side-links-heading">
        <h2 id="side-links-heading" className="font-ds-display text-[24px] font-extrabold text-ds-ink">
          Beside the Course
        </h2>
        <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          {SIDE_LINKS.map((item) => (
            <li key={item.path}>
              <Link
                to={item.path}
                className="group flex h-full items-start justify-between gap-4 rounded-[18px] border-[1.5px] border-ds-ink-line bg-ds-sheet p-5 text-ds-ink no-underline shadow-ds-sheet transition-colors hover:bg-ds-mint-tint"
              >
                <div>
                  <h3 className="font-ds-display text-[18px] font-bold text-ds-ink">{item.title}</h3>
                  <p className="mt-1 text-[14px] leading-relaxed text-ds-muted">{item.detail}</p>
                </div>
                <ArrowRight
                  className="mt-1 h-4 w-4 shrink-0 text-ds-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ds-ink"
                  strokeWidth={2}
                />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
