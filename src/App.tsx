import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import type { ManifestData } from './types/chip';
import { loadManifest } from './data/loader';
import { TopNav } from './components/TopNav';
import { GlossaryDrawer } from './components/GlossaryDrawer';
import { getCompletedChapters } from './components/CheckYourself';
import { LifecycleMapPage } from './pages/LifecycleMapPage';
import { TimingChapterPage } from './pages/TimingChapterPage';
import { ExtractionChapterPage } from './pages/ExtractionChapterPage';
import { NoiseChapterPage } from './pages/NoiseChapterPage';
import { PowerChapterPage } from './pages/PowerChapterPage';
import { ReliabilityChapterPage } from './pages/ReliabilityChapterPage';
import { PhysicalVerificationPage } from './pages/PhysicalVerificationPage';
import { LecChapterPage } from './pages/LecChapterPage';
import { SiliconExplorerPage } from './pages/SiliconExplorerPage';
import { LicensesPage } from './pages/LicensesPage';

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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}

      <GlossaryDrawer open={glossaryOpen} onClose={() => setGlossaryOpen(false)} />
    </div>
  );
}

export default App;
