import { Suspense, lazy, useCallback, useEffect, useState, type ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { ManifestData } from './types/chip';
import { loadManifest } from './data/loader';
import { LEGACY_CHAPTER_REDIRECTS, findTopic } from './data/course';
import { TopNav } from './components/TopNav';
import { GlossaryDrawer } from './components/GlossaryDrawer';
import { getCompletedChapters } from './components/CheckYourself';
import { HomePage } from './pages/HomePage';

/* Route-level code splitting: three.js, elkjs, and each topic load only when visited */
const FlowOverviewPage = lazy(() => import('./pages/FlowOverviewPage').then((m) => ({ default: m.FlowOverviewPage })));
const FlowTeamsPage = lazy(() => import('./pages/FlowTeamsPage').then((m) => ({ default: m.FlowTeamsPage })));
const ReferencePage = lazy(() => import('./pages/ReferencePage').then((m) => ({ default: m.ReferencePage })));
const TimingChapterPage = lazy(() => import('./pages/TimingChapterPage').then((m) => ({ default: m.TimingChapterPage })));
const TimingCornersPage = lazy(() => import('./pages/TimingCornersTopicPages').then((m) => ({ default: m.TimingCornersPage })));
const TimingVariationPage = lazy(() => import('./pages/TimingCornersTopicPages').then((m) => ({ default: m.TimingVariationPage })));
const TimingFilesPage = lazy(() => import('./pages/TimingFilesTopicPages').then((m) => ({ default: m.TimingFilesPage })));
const ExtractionChapterPage = lazy(() => import('./pages/ExtractionChapterPage').then((m) => ({ default: m.ExtractionChapterPage })));
const NoiseChapterPage = lazy(() => import('./pages/NoiseChapterPage').then((m) => ({ default: m.NoiseChapterPage })));
const PowerChapterPage = lazy(() => import('./pages/PowerChapterPage').then((m) => ({ default: m.PowerChapterPage })));
const ReliabilityChapterPage = lazy(() => import('./pages/ReliabilityChapterPage').then((m) => ({ default: m.ReliabilityChapterPage })));
const PhysicalVerificationPage = lazy(() => import('./pages/PhysicalVerificationPage').then((m) => ({ default: m.PhysicalVerificationPage })));
const LecChapterPage = lazy(() => import('./pages/LecChapterPage').then((m) => ({ default: m.LecChapterPage })));
const SiliconExplorerPage = lazy(() => import('./pages/SiliconExplorerPage').then((m) => ({ default: m.SiliconExplorerPage })));
const LicensesPage = lazy(() => import('./pages/LicensesPage').then((m) => ({ default: m.LicensesPage })));
const GatePairsPage = lazy(() => import('./pages/GatesTopicPages').then((m) => ({ default: m.GatePairsPage })));
const GateFlipFlopPage = lazy(() => import('./pages/GatesTopicPages').then((m) => ({ default: m.GateFlipFlopPage })));
const GateCaptureWindowPage = lazy(() => import('./pages/GatesTopicPages').then((m) => ({ default: m.GateCaptureWindowPage })));
const GateCellPage = lazy(() => import('./pages/CellsTopicPages').then((m) => ({ default: m.GateCellPage })));
const GateLibraryFilesPage = lazy(() => import('./pages/CellsTopicPages').then((m) => ({ default: m.GateLibraryFilesPage })));
const RtlRegistersPage = lazy(() => import('./pages/RtlTopicPages').then((m) => ({ default: m.RtlRegistersPage })));
const RtlCorePage = lazy(() => import('./pages/RtlTopicPages').then((m) => ({ default: m.RtlCorePage })));
const RtlVerilogPage = lazy(() => import('./pages/RtlFilesTopicPages').then((m) => ({ default: m.RtlVerilogPage })));
const RtlConstraintsPage = lazy(() => import('./pages/RtlFilesTopicPages').then((m) => ({ default: m.RtlConstraintsPage })));
const SynthesisStagesPage = lazy(() => import('./pages/SynthesisTopicPages').then((m) => ({ default: m.SynthesisStagesPage })));
const SynthesisMappingPage = lazy(() => import('./pages/SynthesisTopicPages').then((m) => ({ default: m.SynthesisMappingPage })));
const SynthesisNetlistPage = lazy(() => import('./pages/SynthesisFilesTopicPages').then((m) => ({ default: m.SynthesisNetlistPage })));
const FloorplanPlanPage = lazy(() => import('./pages/FloorplanTopicPages').then((m) => ({ default: m.FloorplanPlanPage })));
const FloorplanGridPage = lazy(() => import('./pages/FloorplanTopicPages').then((m) => ({ default: m.FloorplanGridPage })));
const FloorplanDefPage = lazy(() => import('./pages/FloorplanFilesTopicPages').then((m) => ({ default: m.FloorplanDefPage })));
const PlacementSpreadingPage = lazy(() => import('./pages/PlacementTopicPages').then((m) => ({ default: m.PlacementSpreadingPage })));
const PlacementRepairPage = lazy(() => import('./pages/PlacementTopicPages').then((m) => ({ default: m.PlacementRepairPage })));
const PlacementLogsPage = lazy(() => import('./pages/PlacementFilesTopicPages').then((m) => ({ default: m.PlacementLogsPage })));
const ClockTreeTreePage = lazy(() => import('./pages/ClockTreeTopicPages').then((m) => ({ default: m.ClockTreeTreePage })));
const ClockTreeSkewPage = lazy(() => import('./pages/ClockTreeTopicPages').then((m) => ({ default: m.ClockTreeSkewPage })));
const ClockTreeReportsPage = lazy(() => import('./pages/ClockTreeFilesTopicPages').then((m) => ({ default: m.ClockTreeReportsPage })));
const LateFixesChangePage = lazy(() => import('./pages/LateFixesTopicPages').then((m) => ({ default: m.LateFixesChangePage })));
const LateFixesRepairPage = lazy(() => import('./pages/LateFixesTopicPages').then((m) => ({ default: m.LateFixesRepairPage })));
const LateFixesRerunsPage = lazy(() => import('./pages/LateFixesFilesTopicPages').then((m) => ({ default: m.LateFixesRerunsPage })));
const HierarchyBlocksPage = lazy(() => import('./pages/HierarchyTopicPages').then((m) => ({ default: m.HierarchyBlocksPage })));
const HierarchyMacrosPage = lazy(() => import('./pages/HierarchyTopicPages').then((m) => ({ default: m.HierarchyMacrosPage })));
const HierarchyBudgetsPage = lazy(() => import('./pages/HierarchyBudgetTopicPages').then((m) => ({ default: m.HierarchyBudgetsPage })));
const HierarchyHandoffsPage = lazy(() => import('./pages/HierarchyBudgetTopicPages').then((m) => ({ default: m.HierarchyHandoffsPage })));
const PowerGatingClockPage = lazy(() => import('./pages/LowPowerClockTopicPages').then((m) => ({ default: m.PowerGatingClockPage })));
const PowerDomainsPage = lazy(() => import('./pages/LowPowerTopicPages').then((m) => ({ default: m.PowerDomainsPage })));
const PowerCellChoicePage = lazy(() => import('./pages/LowPowerTopicPages').then((m) => ({ default: m.PowerCellChoicePage })));
const PowerFilesPage = lazy(() => import('./pages/LowPowerFilesTopicPages').then((m) => ({ default: m.PowerFilesPage })));
const TestWhyPage = lazy(() => import('./pages/TestWhyTopicPages').then((m) => ({ default: m.TestWhyPage })));
const TestScanPage = lazy(() => import('./pages/TestScanTopicPages').then((m) => ({ default: m.TestScanPage })));
const TestCostPage = lazy(() => import('./pages/TestScanTopicPages').then((m) => ({ default: m.TestCostPage })));
const TestFilesPage = lazy(() => import('./pages/TestFilesTopicPages').then((m) => ({ default: m.TestFilesPage })));
const TapeoutStreamPage = lazy(() => import('./pages/TapeoutStreamTopicPages').then((m) => ({ default: m.TapeoutStreamPage })));
const TapeoutMasksPage = lazy(() => import('./pages/TapeoutFabTopicPages').then((m) => ({ default: m.TapeoutMasksPage })));
const TapeoutWaferPage = lazy(() => import('./pages/TapeoutFabTopicPages').then((m) => ({ default: m.TapeoutWaferPage })));
const TapeoutFilesPage = lazy(() => import('./pages/TapeoutFilesTopicPages').then((m) => ({ default: m.TapeoutFilesPage })));
const ProcessFinsPage = lazy(() => import('./pages/ProcessTopicPages').then((m) => ({ default: m.ProcessFinsPage })));
const ProcessScalingPage = lazy(() => import('./pages/ProcessTopicPages').then((m) => ({ default: m.ProcessScalingPage })));
const ProcessRulesPage = lazy(() => import('./pages/ProcessRulesTopicPages').then((m) => ({ default: m.ProcessRulesPage })));
const ProcessTechFilePage = lazy(() => import('./pages/ProcessRulesTopicPages').then((m) => ({ default: m.ProcessTechFilePage })));
const RoutingGlobalPage = lazy(() => import('./pages/RoutingTopicPages').then((m) => ({ default: m.RoutingGlobalPage })));
const RoutingDetailedPage = lazy(() => import('./pages/RoutingTopicPages').then((m) => ({ default: m.RoutingDetailedPage })));
const RoutingFilesPage = lazy(() => import('./pages/RoutingFilesTopicPages').then((m) => ({ default: m.RoutingFilesPage })));
const TransistorSwitchPage = lazy(() => import('./pages/TransistorTopicPages').then((m) => ({ default: m.TransistorSwitchPage })));
const TransistorBuildPage = lazy(() => import('./pages/TransistorTopicPages').then((m) => ({ default: m.TransistorBuildPage })));
const TransistorOperatePage = lazy(() => import('./pages/TransistorTopicPages').then((m) => ({ default: m.TransistorOperatePage })));
const TransistorCmosPage = lazy(() => import('./pages/TransistorTopicPages').then((m) => ({ default: m.TransistorCmosPage })));

function RouteFallback() {
  return (
    <div className="mx-auto max-w-[1420px] px-5 py-20 font-ds-mono text-xs font-semibold text-ds-muted">
      Loading page...
    </div>
  );
}

/** One route per page of a topic, plus a redirect from the bare topic path to its first page. */
function topicRoutes(topicId: string, render: (pageSlug: string) => ReactElement) {
  const topic = findTopic(topicId);
  return [
    ...topic.pages.map((page) => <Route key={page.path} path={page.path} element={render(page.slug)} />),
    <Route
      key={`${topicId}-index`}
      path={`/learn/${topicId}`}
      element={<Navigate to={topic.pages[0].path} replace />}
    />,
  ];
}

export function App() {
  const { pathname } = useLocation();
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeSpecimenId, setActiveSpecimenId] = useState<string>('micro_pipe');
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [completedChapters, setCompletedChapters] = useState<Set<string>>(() =>
    getCompletedChapters()
  );

  useEffect(() => {
    loadManifest()
      .then((m) => {
        setManifest(m);
        if (m.specimens.length > 0 && !m.specimens.some((s) => s.id === activeSpecimenId)) {
          setActiveSpecimenId(m.specimens[0].id);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Could not load specimen manifest');
      });
  }, []);

  /* Each page is short and starts at its title, so a new page always opens at the top */
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  const handleChapterCompleted = useCallback((chapterId: string) => {
    setCompletedChapters((prev) => {
      if (prev.has(chapterId)) return prev;
      const next = new Set(prev);
      next.add(chapterId);
      return next;
    });
  }, []);

  return (
    <div className="min-h-screen bg-ds-canvas text-ds-ink">
      <TopNav
        completedChapters={completedChapters}
        onOpenGlossary={() => setGlossaryOpen(true)}
      />

      {error ? (
        <div className="mx-auto max-w-xl px-6 py-20">
          <div className="ds-sheet p-8 text-center">
            <h1 className="font-ds-display text-2xl font-extrabold text-ds-ink">
              Baked SKY130 data not found
            </h1>
            <p className="mt-3 text-sm text-ds-muted">{error}</p>
          </div>
        </div>
      ) : !manifest ? (
        <div className="mx-auto max-w-7xl px-6 py-20 font-ds-mono text-xs font-semibold text-ds-muted">
          Loading SkyWater SKY130 manifest...
        </div>
      ) : (
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<HomePage completedChapters={completedChapters} />} />

            {topicRoutes('flow', (pageSlug) =>
              pageSlug === 'teams' ? (
                <FlowTeamsPage completedChapters={completedChapters} onChapterCompleted={handleChapterCompleted} />
              ) : (
                <FlowOverviewPage
                  manifest={manifest}
                  activeSpecimenId={activeSpecimenId}
                  onChangeSpecimen={setActiveSpecimenId}
                  completedChapters={completedChapters}
                />
              ),
            )}

            <Route
              path="/learn/transistors/switch"
              element={
                <TransistorSwitchPage
                  manifest={manifest}
                  completedChapters={completedChapters}
                  onChapterCompleted={handleChapterCompleted}
                />
              }
            />
            <Route
              path="/learn/transistors/build"
              element={
                <TransistorBuildPage
                  manifest={manifest}
                  completedChapters={completedChapters}
                  onChapterCompleted={handleChapterCompleted}
                />
              }
            />
            <Route
              path="/learn/transistors/operate"
              element={
                <TransistorOperatePage
                  manifest={manifest}
                  completedChapters={completedChapters}
                  onChapterCompleted={handleChapterCompleted}
                />
              }
            />
            <Route
              path="/learn/transistors/cmos-pair"
              element={
                <TransistorCmosPage
                  manifest={manifest}
                  completedChapters={completedChapters}
                  onChapterCompleted={handleChapterCompleted}
                />
              }
            />
            <Route path="/learn/transistors" element={<Navigate to="/learn/transistors/switch" replace />} />

            {topicRoutes('gates', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'pairs':
                  return <GatePairsPage {...props} />;
                case 'flip-flop':
                  return <GateFlipFlopPage {...props} />;
                case 'capture-window':
                  return <GateCaptureWindowPage {...props} />;
                case 'cell':
                  return <GateCellPage {...props} />;
                default:
                  return <GateLibraryFilesPage {...props} />;
              }
            })}

            {topicRoutes('rtl', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'registers':
                  return <RtlRegistersPage {...props} />;
                case 'processor-core':
                  return <RtlCorePage {...props} />;
                case 'reading-verilog':
                  return <RtlVerilogPage {...props} />;
                default:
                  return <RtlConstraintsPage {...props} />;
              }
            })}

            {topicRoutes('synthesis', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'stages':
                  return <SynthesisStagesPage {...props} />;
                case 'mapping':
                  return <SynthesisMappingPage {...props} />;
                default:
                  return <SynthesisNetlistPage {...props} />;
              }
            })}

            {topicRoutes('floorplan', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'die-rows-pins':
                  return <FloorplanPlanPage {...props} />;
                case 'power-grid':
                  return <FloorplanGridPage {...props} />;
                default:
                  return <FloorplanDefPage {...props} />;
              }
            })}

            {topicRoutes('placement', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'spreading':
                  return <PlacementSpreadingPage {...props} />;
                case 'repair':
                  return <PlacementRepairPage {...props} />;
                default:
                  return <PlacementLogsPage {...props} />;
              }
            })}

            {topicRoutes('clock-tree', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'tree':
                  return <ClockTreeTreePage {...props} />;
                case 'skew':
                  return <ClockTreeSkewPage {...props} />;
                default:
                  return <ClockTreeReportsPage {...props} />;
              }
            })}

            {topicRoutes('routing', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'global':
                  return <RoutingGlobalPage {...props} />;
                case 'detailed':
                  return <RoutingDetailedPage {...props} />;
                default:
                  return <RoutingFilesPage {...props} />;
              }
            })}

            {topicRoutes('late-fixes', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'change-orders':
                  return <LateFixesChangePage {...props} />;
                case 'repair':
                  return <LateFixesRepairPage {...props} />;
                default:
                  return <LateFixesRerunsPage {...props} />;
              }
            })}

            {topicRoutes('hierarchy', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'blocks':
                  return <HierarchyBlocksPage {...props} />;
                case 'macros':
                  return <HierarchyMacrosPage {...props} />;
                case 'budgets':
                  return <HierarchyBudgetsPage {...props} />;
                default:
                  return <HierarchyHandoffsPage {...props} />;
              }
            })}

            {topicRoutes('modern-processes', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'fins':
                  return <ProcessFinsPage {...props} />;
                case 'scaling':
                  return <ProcessScalingPage {...props} />;
                case 'rules':
                  return <ProcessRulesPage {...props} />;
                default:
                  return <ProcessTechFilePage {...props} />;
              }
            })}

            {topicRoutes('low-power', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'clock-gating':
                  return <PowerGatingClockPage {...props} />;
                case 'power-domains':
                  return <PowerDomainsPage {...props} />;
                case 'cell-choice':
                  return <PowerCellChoicePage {...props} />;
                default:
                  return <PowerFilesPage {...props} />;
              }
            })}

            {topicRoutes('test', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'why-test':
                  return <TestWhyPage {...props} />;
                case 'scan-chains':
                  return <TestScanPage {...props} />;
                case 'test-cost':
                  return <TestCostPage {...props} />;
                default:
                  return <TestFilesPage {...props} />;
              }
            })}

            {topicRoutes('tapeout', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'stream-out':
                  return <TapeoutStreamPage {...props} />;
                case 'masks':
                  return <TapeoutMasksPage {...props} />;
                case 'wafer-to-package':
                  return <TapeoutWaferPage {...props} />;
                default:
                  return <TapeoutFilesPage {...props} />;
              }
            })}

            {topicRoutes('equivalence', (pageSlug) => (
              <LecChapterPage
                pageSlug={pageSlug}
                completedChapters={completedChapters}
                onChapterCompleted={handleChapterCompleted}
              />
            ))}
            {topicRoutes('timing', (pageSlug) => {
              const props = { completedChapters, onChapterCompleted: handleChapterCompleted };
              switch (pageSlug) {
                case 'corners':
                  return <TimingCornersPage {...props} />;
                case 'variation':
                  return <TimingVariationPage {...props} />;
                case 'files':
                  return <TimingFilesPage {...props} />;
                default:
                  return (
                    <TimingChapterPage
                      pageSlug={pageSlug}
                      manifest={manifest}
                      activeSpecimenId={activeSpecimenId}
                      onChangeSpecimen={setActiveSpecimenId}
                      completedChapters={completedChapters}
                      onChapterCompleted={handleChapterCompleted}
                    />
                  );
              }
            })}
            {topicRoutes('extraction', (pageSlug) => (
              <ExtractionChapterPage
                pageSlug={pageSlug}
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                completedChapters={completedChapters}
                onChapterCompleted={handleChapterCompleted}
              />
            ))}
            {topicRoutes('noise', (pageSlug) => (
              <NoiseChapterPage
                pageSlug={pageSlug}
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                completedChapters={completedChapters}
                onChapterCompleted={handleChapterCompleted}
              />
            ))}
            {topicRoutes('power', (pageSlug) => (
              <PowerChapterPage
                pageSlug={pageSlug}
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                completedChapters={completedChapters}
                onChapterCompleted={handleChapterCompleted}
              />
            ))}
            {topicRoutes('reliability', (pageSlug) => (
              <ReliabilityChapterPage
                pageSlug={pageSlug}
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                completedChapters={completedChapters}
                onChapterCompleted={handleChapterCompleted}
              />
            ))}
            {topicRoutes('physical-verification', (pageSlug) => (
              <PhysicalVerificationPage
                pageSlug={pageSlug}
                manifest={manifest}
                completedChapters={completedChapters}
                onChapterCompleted={handleChapterCompleted}
              />
            ))}

            {/* Old single-page chapter addresses keep working */}
            {Object.entries(LEGACY_CHAPTER_REDIRECTS).map(([from, to]) => (
              <Route key={from} path={from} element={<Navigate to={to} replace />} />
            ))}

            <Route
              path="/explorer"
              element={
                <SiliconExplorerPage
                  manifest={manifest}
                  activeSpecimenId={activeSpecimenId}
                  onChangeSpecimen={setActiveSpecimenId}
                />
              }
            />
            <Route
              path="/reference"
              element={
                <ReferencePage
                  manifest={manifest}
                  activeSpecimenId={activeSpecimenId}
                  onChangeSpecimen={setActiveSpecimenId}
                />
              }
            />
            <Route path="/licenses" element={<LicensesPage manifest={manifest} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      )}

      <GlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}

export default App;
