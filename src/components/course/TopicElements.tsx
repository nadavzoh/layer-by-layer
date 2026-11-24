import type { ReactNode } from 'react';
import { BookOpen, Terminal } from 'lucide-react';

/*
 * Shared course building blocks carried across topics:
 * industry-standard file contracts, optional deep dives,
 * downstream dependencies, and working vocabulary.
 */

export interface StandardArtifact {
  /** Industry standard name, e.g. "OASIS", "DEF", "Liberty" */
  name: string;
  /** Typical file extension or database form, e.g. ".oas", ".def", "Binary DB" */
  format: string;
  /** Short role label, e.g. "Modern default", "Legacy format", "Interchange snapshot" */
  role?: string;
  /** What truth this artifact represents and what information lives inside it */
  contains: ReactNode;
  /** Which stage or team produces it */
  writtenBy: string;
  /** Which downstream stages or teams consume it */
  readBy: string;
}

export function IndustryStandards({
  title = 'Industry-standard files',
  intro,
  standards,
  notStandardized,
}: {
  title?: string;
  intro: ReactNode;
  standards: StandardArtifact[];
  /** Honest note on what this stage uses or produces that has no universal format */
  notStandardized?: ReactNode;
}) {
  return (
    <section className="mt-14" aria-labelledby="industry-standards">
      <h2 id="industry-standards" className="font-ds-display text-[28px] font-extrabold text-ds-ink">
        {title}
      </h2>
      <p className="prose-measure mt-3 text-[16px] leading-[1.7] text-ds-ink-body">{intro}</p>
      <div className={`mt-6 grid grid-cols-1 gap-4 ${standards.length > 1 ? 'lg:grid-cols-2' : 'max-w-3xl'}`}>
        {standards.map((s) => (
          <div
            key={`${s.name}-${s.format}`}
            className="flex flex-col overflow-hidden rounded-[14px] border-[1.5px] border-ds-line bg-ds-sheet"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
              <h3 className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="font-ds-display text-[19px] font-bold text-ds-ink">{s.name}</span>
                <span className="font-ds-mono text-xs font-bold text-ds-mint-deep">{s.format}</span>
              </h3>
              {s.role && <span className="font-ds-mono text-xs font-semibold text-ds-muted">{s.role}</span>}
            </div>
            <div className="flex-1 space-y-2.5 px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">
              {s.contains}
            </div>
            <dl className="grid grid-cols-1 gap-3 border-t-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5 sm:grid-cols-2">
              <div>
                <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">Written by</dt>
                <dd className="mt-0.5 text-[13.5px] font-semibold text-ds-ink">{s.writtenBy}</dd>
              </div>
              <div>
                <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">Read by</dt>
                <dd className="mt-0.5 text-[13.5px] font-semibold text-ds-ink">{s.readBy}</dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
      {notStandardized && (
        <div className={`mt-4 rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft px-5 py-4 ${standards.length === 1 ? 'max-w-3xl' : ''}`}>
          <p className="max-w-5xl text-[14.5px] leading-relaxed text-ds-ink-body">
            <span className="font-bold text-ds-ink">Where standards stop: </span>
            {notStandardized}
          </p>
        </div>
      )}
    </section>
  );
}

/** Optional collapsible deep dive for physics, math, or algorithms. Collapsed by default and used selectively. */
export function DeepDive({
  title,
  summary,
  children,
}: {
  title: ReactNode;
  summary: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="group mt-8 max-w-4xl rounded-[14px] border-[1.5px] border-ds-line bg-ds-sheet">
      <summary className="flex cursor-pointer list-none items-start gap-3.5 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <BookOpen className="mt-1 h-4 w-4 shrink-0 text-ds-mint-deep" strokeWidth={2} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-mint-deep">
            Optional deep dive
          </span>
          <span className="mt-0.5 block text-[16px] font-bold leading-snug text-ds-ink">{title}</span>
          <span className="mt-0.5 block text-[14px] leading-snug text-ds-muted">{summary}</span>
        </span>
        <span className="mt-1 shrink-0 rounded-[8px] border-[1.5px] border-ds-line bg-ds-draft px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink group-open:hidden">
          Show
        </span>
        <span className="mt-1 hidden shrink-0 rounded-[8px] border-[1.5px] border-ds-ink-line bg-ds-mint px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink group-open:inline">
          Hide
        </span>
      </summary>
      <div className="space-y-3 border-t-[1.5px] border-ds-line px-5 py-5 text-[15px] leading-[1.7] text-ds-ink-body">
        {children}
      </div>
    </details>
  );
}

export interface Dependency {
  /** The downstream step or tool category */
  consumer: string;
  /** What it takes from this topic */
  reads: ReactNode;
  /** What has to happen again when this topic's output changes */
  rerun: ReactNode;
}

export function DependsOnThis({ intro, items }: { intro: ReactNode; items: Dependency[] }) {
  return (
    <section className="mt-14" aria-labelledby="depends-on-this">
      <h2 id="depends-on-this" className="font-ds-display text-[28px] font-extrabold text-ds-ink">
        What depends on this
      </h2>
      <p className="prose-measure mt-3 text-[16px] leading-[1.7] text-ds-ink-body">{intro}</p>
      <div className="ds-sheet mt-6 overflow-hidden">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b-[1.5px] border-ds-line bg-ds-draft">
              {['Downstream step', 'What it takes from here', 'When this changes'].map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="px-5 py-3 font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y-[1.5px] divide-ds-line">
            {items.map((item) => (
              <tr key={item.consumer} className="align-top">
                <th scope="row" className="w-[21%] px-5 py-4 text-[15px] font-bold leading-snug text-ds-ink">
                  {item.consumer}
                </th>
                <td className="w-[39%] px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{item.reads}</td>
                <td className="px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{item.rerun}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export interface SpokenTerm {
  term: string;
  /** How it tends to be said aloud or abbreviated */
  said?: string;
  meaning: ReactNode;
}

export function WordsYoullHear({ intro, terms }: { intro: ReactNode; terms: SpokenTerm[] }) {
  return (
    <section className="mt-14" aria-labelledby="words-youll-hear">
      <h2 id="words-youll-hear" className="font-ds-display text-[28px] font-extrabold text-ds-ink">
        Words you'll hear
      </h2>
      <p className="prose-measure mt-3 text-[16px] leading-[1.7] text-ds-ink-body">{intro}</p>
      <dl className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {terms.map((t) => (
          <div key={t.term} className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-5 py-4">
            <dt className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[16px] font-bold text-ds-ink">{t.term}</span>
              {t.said && <span className="font-ds-mono text-xs font-semibold text-ds-muted">{t.said}</span>}
            </dt>
            <dd className="mt-1.5 text-[14.5px] leading-relaxed text-ds-ink-body">{t.meaning}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export interface RunStep {
  label: ReactNode;
  code: string;
}

/** Optional hands-on box: exact commands for the open-source tools. Collapsed by default. */
export function RunItYourself({ summary, intro, steps, outro }: { summary: string; intro: ReactNode; steps: RunStep[]; outro?: ReactNode }) {
  return (
    <details className="group mt-10 rounded-[14px] border-[1.5px] border-ds-line bg-ds-sheet">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <Terminal className="h-4 w-4 shrink-0 text-ds-muted" strokeWidth={2} aria-hidden />
        <span className="text-[15px] font-bold text-ds-ink">Run it yourself (optional)</span>
        <span className="text-[14.5px] text-ds-muted">{summary}</span>
        <span className="ml-auto font-ds-mono text-xs font-bold text-ds-muted group-open:hidden">Show</span>
        <span className="ml-auto hidden font-ds-mono text-xs font-bold text-ds-muted group-open:inline">Hide</span>
      </summary>
      <div className="border-t-[1.5px] border-ds-line px-5 py-5">
        <p className="prose-measure text-[14.5px] leading-relaxed text-ds-ink-body">{intro}</p>
        <ol className="mt-4 space-y-4">
          {steps.map((step, i) => (
            <li key={i}>
              <p className="text-[14.5px] font-semibold leading-relaxed text-ds-ink">
                <span className="mr-2 font-ds-mono text-xs font-bold text-ds-muted">{i + 1}.</span>
                {step.label}
              </p>
              <pre className="mt-2 overflow-x-auto rounded-[10px] border-[1.5px] border-ds-line bg-ds-draft px-4 py-3 font-ds-mono text-[12.5px] leading-relaxed text-ds-ink">
                <code>{step.code}</code>
              </pre>
            </li>
          ))}
        </ol>
        {outro && <p className="prose-measure mt-4 text-[14.5px] leading-relaxed text-ds-ink-body">{outro}</p>}
      </div>
    </details>
  );
}
