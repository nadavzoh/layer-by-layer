import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers, FileCode2, Cpu, ShieldCheck, CheckCircle2 } from 'lucide-react';
import type { FlowStageId, ManifestData, StagesData } from '../types/chip';
import { CHAPTERS, FLOW_STAGES, OVERVIEW_ONLY_DISCIPLINES } from '../data/curriculum';
import { loadStages } from '../data/loader';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { LayerStackIllustration } from '../components/LayerStackIllustration';
import { topicPageCheckId } from '../components/TopicShell';
import { COURSE_TOPICS } from '../data/course';

interface LifecycleMapPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  completedChapters: Set<string>;
}

const PHASE_ACCENT: Record<string, string> = {
  Frontend: 'border-ds-ink-line bg-ds-violet text-ds-violet-ink',
  'Physical Implementation': 'border-ds-ink-line bg-ds-sky text-ds-sky-ink',
  'Extraction & Verification': 'border-ds-ink-line bg-ds-mint text-ds-ink',
  Release: 'border-ds-ink-line bg-ds-amber text-ds-ink',
};

export function LifecycleMapPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  completedChapters,
}: LifecycleMapPageProps) {
  const [selectedStage, setSelectedStage] = useState<FlowStageId>('synth');
  const [stagesData, setStagesData] = useState<StagesData | null>(null);
  const [loadingStages, setLoadingStages] = useState(true);

  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  useEffect(() => {
    let cancelled = false;
    setLoadingStages(true);
    loadStages(activeSpecimen.id)
      .then((data) => {
        if (!cancelled) {
          setStagesData(data);
          setLoadingStages(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingStages(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const stageMeta = FLOW_STAGES.find((s) => s.id === selectedStage) ?? FLOW_STAGES[0];
  const stageExcerpt = stagesData?.excerpts[selectedStage];

  return (
    <main className="mx-auto max-w-[1420px] px-5 pb-24 pt-10">
      {/* Editorial Hero */}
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
            <Link to="/learn/transistors/switch" className="ds-btn ds-btn-primary no-underline">
              <span>Start at the beginning: Transistors</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
            <Link to="/explorer" className="ds-btn no-underline">
              <Layers className="h-4 w-4 text-ds-mint-deep" strokeWidth={2} />
              <span>Open 2D / 3D Silicon Explorer</span>
            </Link>
          </div>
        </div>

        <figure className="ds-sheet m-0 hidden overflow-hidden p-3 lg:block">
          <LayerStackIllustration />
          <figcaption className="border-t-[1.5px] border-ds-line px-2 pb-1 pt-2.5 text-[13px] leading-snug text-ds-muted">
            A chip is built layer by layer: transistors in the silicon, then five levels of metal wiring that
            grow wider toward the top. Simplified and not to scale.
          </figcaption>
        </figure>
      </div>

      {/* Course arc: topics in bottom-up order */}
      <section className="mt-14" aria-labelledby="course-arc-heading">
        <div className="max-w-3xl">
          <h2 id="course-arc-heading" className="font-ds-display text-[30px] font-extrabold text-ds-ink">
            The Course, Bottom Up
          </h2>
          <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
            Seven topics, each split into short pages. Start with a single transistor and climb until a
            finished design is ready for the foundry. Topics marked Planned are on the roadmap and not yet
            written.
          </p>
        </div>

        <ol className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COURSE_TOPICS.map((topic) => {
            const ready = topic.status === 'ready';
            const pages =
              topic.id === 'signoff'
                ? CHAPTERS.map((ch) => ({ key: ch.id, label: ch.shortTitle, path: ch.path, done: completedChapters.has(ch.id) }))
                : topic.pages.map((pg) => ({
                    key: pg.slug,
                    label: pg.label,
                    path: pg.path,
                    done: completedChapters.has(topicPageCheckId(topic.id, pg.slug)),
                  }));
            return (
              <li
                key={topic.id}
                className={`flex flex-col rounded-[18px] border-[1.5px] p-5 ${
                  ready ? 'border-ds-ink-line bg-ds-sheet shadow-ds-sheet' : 'border-ds-line bg-ds-draft'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-muted">{topic.number}</span>
                  <span className={`ds-badge ${ready ? 'bg-ds-mint' : 'bg-ds-sheet !border-ds-line text-ds-muted'}`}>
                    {ready ? 'Interactive' : 'Planned'}
                  </span>
                </div>
                <h3 className="mt-3 font-ds-display text-[21px] font-extrabold leading-tight text-ds-ink">{topic.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-ds-ink-body">{topic.question}</p>

                {pages.length > 0 ? (
                  <ul className="mt-4 space-y-1.5">
                    {pages.map((pg, i) => (
                      <li key={pg.key}>
                        <Link
                          to={pg.path}
                          className="group flex items-center gap-2.5 rounded-[9px] border-[1.5px] border-ds-line bg-ds-sheet px-3 py-2 text-[14px] font-semibold text-ds-ink no-underline transition-colors hover:border-ds-ink-line hover:bg-ds-mint-tint"
                        >
                          <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-muted">
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 truncate">{pg.label}</span>
                          {pg.done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-ds-mint-deep" strokeWidth={2} />
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ds-muted transition-transform group-hover:translate-x-0.5" strokeWidth={2} />
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="mt-4 space-y-1.5 text-[14px] text-ds-muted">
                    {(topic.plannedPages ?? []).map((name) => (
                      <li key={name} className="flex items-center gap-2.5 px-1">
                        <span aria-hidden="true" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-ds-sep" />
                        <span>{name}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {topic.related && (
                  <p className="mt-auto pt-4 text-[13.5px] text-ds-muted">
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
              </li>
            );
          })}
        </ol>
      </section>

      {/* Flagship Interactive Lifecycle Flow Map */}
      <LabFrame
        title="The Digital Chip Implementation & Signoff Lifecycle"
        subtitle="Select any Flow Stage to inspect its inputs, tool category, outputs, and real SKY130 file excerpts."
        provenance="Flow Output"
        provenanceDetail={`Generated by running ${manifest.orfsImage} on SkyWater ${manifest.pdk} (${manifest.corner}) for ${activeSpecimen.name}.`}
        headerRight={
          <SpecimenPillSwitcher
            specimens={manifest.specimens}
            activeId={activeSpecimen.id}
            onChange={onChangeSpecimen}
          />
        }
      >
        {/* Interactive Horizontal Flow Diagram */}
        <div className="overflow-x-auto border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-6">
          <div className="min-w-[980px]">
            <div className="mb-3 grid grid-cols-9 gap-2 text-center font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
              <div className="col-span-2 border-b-[1.5px] border-ds-line pb-1.5">1. Frontend RTL &amp; Synth</div>
              <div className="col-span-4 border-b-[1.5px] border-ds-line pb-1.5">2. Physical Implementation (Place &amp; Route)</div>
              <div className="col-span-2 border-b-[1.5px] border-ds-line pb-1.5">3. Extraction &amp; Signoff</div>
              <div className="col-span-1 border-b-[1.5px] border-ds-line pb-1.5">4. Fab</div>
            </div>

            <div className="relative grid grid-cols-9 gap-2">
              {FLOW_STAGES.map((st, idx) => {
                const active = st.id === selectedStage;
                return (
                  <div key={st.id} className="relative flex items-center">
                    <button
                      type="button"
                      onClick={() => setSelectedStage(st.id)}
                      aria-pressed={active}
                      className={`group relative z-10 flex h-28 w-full flex-col justify-between rounded-[11px] border-[1.5px] p-3 text-left transition-all ${
                        active
                          ? 'border-ds-ink-line bg-ds-mint shadow-ds-chip'
                          : 'border-ds-line bg-ds-sheet hover:border-ds-ink-line'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-ink">
                          0{idx + 1}
                        </span>
                        {st.id === 'extract' && (
                          <span className="rounded-[6px] border border-ds-ink-line bg-ds-mint-tint px-2 py-0.5 font-ds-mono text-xs font-bold text-ds-ink">
                            RC
                          </span>
                        )}
                        {st.id === 'signoff' && (
                          <span className="rounded-[6px] border border-ds-ink-line bg-ds-amber px-2 py-0.5 font-ds-mono text-xs font-bold text-ds-ink">
                            6x
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="text-[13px] font-bold leading-tight text-ds-ink">
                          {st.shortLabel}
                        </div>
                        <div className="mt-1 font-ds-mono text-xs text-ds-muted">
                          {st.id === 'rtl'
                            ? '.v / .sdc'
                            : st.id === 'synth'
                              ? 'netlist.v'
                              : st.id === 'extract'
                                ? '.spef'
                                : st.id === 'signoff'
                                  ? 'reports'
                                  : st.id === 'tapeout'
                                    ? '.gds'
                                    : '.def'}
                        </div>
                      </div>
                    </button>

                    {idx < FLOW_STAGES.length - 1 && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-2 z-20 flex h-4 w-4 items-center justify-center rounded-full border border-ds-line bg-ds-sheet text-ds-ink"
                      >
                        <ArrowRight className="h-3 w-3" strokeWidth={2.2} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-4 text-xs leading-relaxed text-ds-muted">
              Note: fast timing, power, and design-rule estimates run continuously during Synthesis, Placement, and Routing; formal Signoff is the final golden gate using extracted parasitics (SPEF) and merged GDSII.
            </div>
          </div>
        </div>

        {/* Selected Stage Inspector Split View */}
        <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[1fr_1.05fr] lg:divide-x-[1.5px] lg:divide-y-0">
          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-ds-display text-2xl font-extrabold text-ds-ink">
                {stageMeta.title}
              </h3>
              <span className={`ds-badge ${PHASE_ACCENT[stageMeta.phase]}`}>
                {stageMeta.phase}
              </span>
            </div>

            <p className="text-[15.5px] leading-relaxed text-ds-ink-body">{stageMeta.oneLine}</p>

            {stageExcerpt && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {stageExcerpt.summaryMetrics.map((m) => (
                  <div key={m.label} className="ds-meter">
                    <div className="font-ds-mono text-xs font-semibold text-ds-muted">{m.label}</div>
                    <div className="mt-1 font-ds-mono text-[15px] font-bold tabular-nums text-ds-ink">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <dl className="space-y-3 text-[14px]">
              <div className="grid grid-cols-[126px_1fr] gap-3">
                <dt className="font-ds-mono text-xs font-bold uppercase text-ds-muted">Key Question</dt>
                <dd className="text-ds-ink">{stageMeta.question}</dd>
              </div>
              <div className="grid grid-cols-[126px_1fr] gap-3">
                <dt className="font-ds-mono text-xs font-bold uppercase text-ds-muted">Inputs</dt>
                <dd className="font-ds-mono text-xs font-semibold text-ds-ink">
                  {stageMeta.inputs.join(' + ')}
                </dd>
              </div>
              <div className="grid grid-cols-[126px_1fr] gap-3">
                <dt className="font-ds-mono text-xs font-bold uppercase text-ds-muted">Outputs</dt>
                <dd className="font-ds-mono text-xs font-semibold text-ds-ink">
                  {stageMeta.outputs.join(', ')}
                </dd>
              </div>
              <div className="grid grid-cols-[126px_1fr] gap-3">
                <dt className="font-ds-mono text-xs font-bold uppercase text-ds-muted">Tool Category</dt>
                <dd className="text-ds-ink">
                  <span className="font-semibold">{stageMeta.toolCategory}</span>
                  <div className="mt-1 text-[13px] text-ds-muted">
                    Open: <span className="font-ds-mono font-semibold text-ds-ink">{stageMeta.openTools}</span> | Industry: {stageMeta.industryExamples}
                  </div>
                </dd>
              </div>
            </dl>

            {stageMeta.linkedChapter && (
              <div className="pt-1">
                <Link
                  to={stageMeta.linkedChapter}
                  className="ds-btn ds-btn-compact ds-btn-primary no-underline"
                >
                  <span>
                    {stageMeta.linkedChapter === '/explorer'
                      ? `Inspect ${activeSpecimen.name} in 2D / 3D Explorer`
                      : 'Open related chapter'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              </div>
            )}
          </div>

          {/* Right: Real File Excerpt from Active SKY130 Run */}
          <div className="flex flex-col bg-ds-scope-bg text-[#E2E8F0]">
            <div className="flex items-center justify-between border-b border-ds-scope-border bg-ds-scope-panel px-4 py-3">
              <div className="flex items-center gap-2 font-ds-mono text-xs font-semibold text-[#F8FAFC]">
                <FileCode2 className="h-4 w-4 text-ds-mint" strokeWidth={1.8} />
                <span>{stageExcerpt?.fileName ?? 'Loading...'}</span>
              </div>
              <span className="font-ds-mono text-xs text-[#B8C4D8]">
                {activeSpecimen.designName} ({activeSpecimen.pdk})
              </span>
            </div>

            <pre className="silicon-scroll max-h-[380px] flex-1 overflow-auto p-4 font-ds-mono text-xs leading-[1.65] text-[#E2E8F0]">
              {loadingStages ? 'Loading real SKY130 stage output...' : stageExcerpt?.fileExcerpt}
            </pre>

            {stageExcerpt && (
              <div className="border-t border-ds-scope-border bg-ds-scope-panel px-4 py-3 text-xs leading-relaxed text-[#B8C4D8]">
                {stageExcerpt.notes}
              </div>
            )}
          </div>
        </div>
      </LabFrame>

      {/* Signoff & Extraction Deep-Dive Curriculum Ledger */}
      <section className="mt-16">
        <div className="max-w-3xl">
          <h2 className="font-ds-display text-[30px] font-extrabold text-ds-ink">
            Signoff Domains &amp; Parasitic Extraction
          </h2>
          <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
            Parasitic Extraction converts physical metal geometry into an electrical RC network (SPEF), which
            then feeds the four electrical signoff domains (Timing, Noise, Power, and Reliability). Meanwhile,
            Physical Verification inspects the drawn masks directly, and Logical Equivalence Checking proves the
            gate netlist still matches the original RTL.
          </p>
        </div>

        <div className="ds-sheet mt-6 overflow-hidden">
          <div className="divide-y-[1.5px] divide-ds-line">
            {CHAPTERS.map((ch) => {
              const solved = completedChapters.has(ch.id);
              return (
                <Link
                  key={ch.id}
                  to={ch.path}
                  className="group grid grid-cols-1 items-center gap-4 px-5 py-4 text-ds-ink no-underline transition-colors hover:bg-ds-draft md:grid-cols-[250px_1fr_210px]"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-ds-display text-[18px] font-bold text-ds-ink group-hover:text-ds-mint-deep">
                        {ch.shortTitle}
                      </span>
                      {solved && (
                        <CheckCircle2 className="h-4 w-4 text-ds-mint-deep" strokeWidth={2} />
                      )}
                    </div>
                    <div className="mt-0.5 font-ds-mono text-xs font-semibold text-ds-muted">
                      {ch.category}
                    </div>
                  </div>

                  <div>
                    <p className="text-[15px] font-semibold text-ds-ink">{ch.question}</p>
                    <p className="mt-1 font-ds-mono text-xs text-ds-muted">
                      Formats: {ch.keyFormats.join(' / ')}
                    </p>
                  </div>

                  <div className="flex items-center justify-between md:justify-end md:gap-3">
                    <span
                      className={`ds-badge ${
                        ch.ready ? 'bg-ds-mint-tint' : 'bg-ds-draft'
                      }`}
                    >
                      {ch.ready ? 'Interactive' : 'Queued'}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-ds-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ds-ink"
                      strokeWidth={2}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Three Real SKY130 Specimens Ledger */}
      <section className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h2 className="font-ds-display text-[30px] font-extrabold text-ds-ink">
              Three Real SKY130 Silicon Specimens
            </h2>
            <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
              Every interactive lab draws from three real digital circuits compiled through the identical
              SkyWater <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">sky130_fd_sc_hd</code> flow - from a
              {` ${manifest.specimens[0]?.metrics.cellCount ?? 35}`}-cell pipeline where every single gate is readable up to a full 32-bit processor core.
            </p>
          </div>
          <Link to="/explorer" className="ds-btn ds-btn-compact no-underline">
            <span>Explore all three in 2D &amp; 3D</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>

        <div className="ds-sheet mt-6 overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                <th className="px-5 py-3.5">Specimen Tier</th>
                <th className="px-4 py-3.5">Design</th>
                <th className="px-4 py-3.5 text-right">Std Cells</th>
                <th className="px-4 py-3.5 text-right">Die Size (um)</th>
                <th className="px-4 py-3.5 text-right">Clock Period</th>
                <th className="px-4 py-3.5 text-right">Setup Slack</th>
                <th className="px-4 py-3.5 text-right">Worst IR Drop</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {manifest.specimens.map((sp) => (
                <tr
                  key={sp.id}
                  onClick={() => onChangeSpecimen(sp.id)}
                  className={`cursor-pointer transition-colors ${
                    sp.id === activeSpecimen.id ? 'bg-ds-mint-tint' : 'hover:bg-ds-draft'
                  }`}
                >
                  <td className="px-5 py-4 font-bold text-ds-ink">
                    <div className="flex items-center gap-2">
                      <Cpu className="h-4 w-4 text-ds-mint-deep" strokeWidth={2} />
                      <span>{sp.tier}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-bold text-ds-ink">{sp.name}</div>
                    <div className="text-xs text-ds-muted">{sp.tagline}</div>
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono font-semibold tabular-nums text-ds-ink">
                    {sp.metrics.cellCount.toLocaleString()}
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono tabular-nums text-ds-muted">
                    {sp.metrics.dieWidthUm.toFixed(0)} x {sp.metrics.dieHeightUm.toFixed(0)}
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono tabular-nums text-ds-muted">
                    {sp.metrics.clockPeriodNs.toFixed(2)} ns
                  </td>
                  <td
                    className={`px-4 py-4 text-right font-ds-mono font-bold tabular-nums ${
                      sp.metrics.wnsSetupNs >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                    }`}
                  >
                    {sp.metrics.wnsSetupNs >= 0 ? '+' : ''}
                    {sp.metrics.wnsSetupNs.toFixed(3)} ns
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono tabular-nums text-ds-muted">
                    {sp.metrics.irDropWorstMv.toFixed(2)} mV
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Adjacent Verification Disciplines */}
      <section className="mt-16 border-t-[1.5px] border-ds-line pt-12">
        <div className="max-w-3xl">
          <h2 className="font-ds-display text-[28px] font-extrabold text-ds-ink">
            Surrounding Disciplines on the Map
          </h2>
          <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
            Three neighboring engineering disciplines sit right beside signoff and directly shape its inputs,
            constraints, and test modes.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {OVERVIEW_ONLY_DISCIPLINES.map((disc) => (
            <div key={disc.id} className="ds-sheet p-5">
              <div className="flex items-center gap-2 text-ds-ink">
                <ShieldCheck className="h-4 w-4 text-ds-mint-deep" strokeWidth={2} />
                <h3 className="font-ds-display text-[19px] font-bold leading-snug">{disc.title}</h3>
              </div>
              <p className="mt-1.5 font-ds-mono text-xs font-semibold text-ds-muted">
                Sits at: {disc.sitsAt}
              </p>
              <p className="mt-3 text-[14.5px] leading-relaxed text-ds-ink">{disc.question}</p>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ds-muted">
                <span className="font-semibold text-ds-ink">How it touches signoff:</span>{' '}
                {disc.signoffTouchpoint}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
