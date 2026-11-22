import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { ManifestData } from './types/chip';
import { loadManifest } from './data/loader';
import { TopNav } from './components/TopNav';
import { GlossaryDrawer } from './components/GlossaryDrawer';
import { getCompletedChapters } from './components/CheckYourself';
import { LifecycleMapPage } from './pages/LifecycleMapPage';

/* Route-level code splitting: three.js, elkjs, and each chapter load only when visited */
const TimingChapterPage = lazy(() => import('./pages/TimingChapterPage').then((m) => ({ default: m.TimingChapterPage })));
const ExtractionChapterPage = lazy(() => import('./pages/ExtractionChapterPage').then((m) => ({ default: m.ExtractionChapterPage })));
const NoiseChapterPage = lazy(() => import('./pages/NoiseChapterPage').then((m) => ({ default: m.NoiseChapterPage })));
const PowerChapterPage = lazy(() => import('./pages/PowerChapterPage').then((m) => ({ default: m.PowerChapterPage })));
const ReliabilityChapterPage = lazy(() => import('./pages/ReliabilityChapterPage').then((m) => ({ default: m.ReliabilityChapterPage })));
const PhysicalVerificationPage = lazy(() => import('./pages/PhysicalVerificationPage').then((m) => ({ default: m.PhysicalVerificationPage })));
const LecChapterPage = lazy(() => import('./pages/LecChapterPage').then((m) => ({ default: m.LecChapterPage })));
const SiliconExplorerPage = lazy(() => import('./pages/SiliconExplorerPage').then((m) => ({ default: m.SiliconExplorerPage })));
const LicensesPage = lazy(() => import('./pages/LicensesPage').then((m) => ({ default: m.LicensesPage })));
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

export function App() {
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
          <Route
            path="/"
            element={
              <LifecycleMapPage
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                completedChapters={completedChapters}
              />
            }
          />
          <Route
            path="/chapter/timing"
            element={
              <TimingChapterPage
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                onChapterCompleted={handleChapterCompleted}
              />
            }
          />
          <Route
            path="/chapter/extraction"
            element={
              <ExtractionChapterPage
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                onChapterCompleted={handleChapterCompleted}
              />
            }
          />
          <Route
            path="/chapter/noise"
            element={
              <NoiseChapterPage
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                onChapterCompleted={handleChapterCompleted}
              />
            }
          />
          <Route
            path="/chapter/power"
            element={
              <PowerChapterPage
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                onChapterCompleted={handleChapterCompleted}
              />
            }
          />
          <Route
            path="/chapter/reliability"
            element={
              <ReliabilityChapterPage
                manifest={manifest}
                activeSpecimenId={activeSpecimenId}
                onChangeSpecimen={setActiveSpecimenId}
                onChapterCompleted={handleChapterCompleted}
              />
            }
          />
          <Route
            path="/chapter/physical"
            element={
              <PhysicalVerificationPage
                manifest={manifest}
                onChapterCompleted={handleChapterCompleted}
              />
            }
          />
          <Route
            path="/chapter/lec"
            element={<LecChapterPage onChapterCompleted={handleChapterCompleted} />}
          />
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
          <Route path="/licenses" element={<LicensesPage manifest={manifest} />} />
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      )}

      <GlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}

export default App;
