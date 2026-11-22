import { useEffect, useState } from 'react';
import { RotateCcw, CheckCircle2, AlertTriangle } from 'lucide-react';
import type { TimingData } from '../types/chip';

interface SetupHoldSandboxProps {
  timing: TimingData;
}

export function SetupHoldSandbox({ timing }: SetupHoldSandboxProps) {
  const baseSetupPath = timing.setupPaths[0];
  const baseHoldPath = timing.holdPaths[0];

  const baseLongDataDelay = baseSetupPath
    ? Math.max(0.4, baseSetupPath.dataArrivalNs - baseSetupPath.launchClockNs)
    : 1.71;
  const baseShortDataDelay = baseHoldPath
    ? Math.max(0.18, baseHoldPath.dataArrivalNs - baseHoldPath.launchClockNs)
    : 0.33;
  const tSetup = baseSetupPath ? Math.max(0.05, baseSetupPath.libraryConstraintNs) : 0.1;
  const tHold = baseHoldPath ? Math.max(0.02, baseHoldPath.libraryConstraintNs) : 0.03;

  const [clockPeriodNs, setClockPeriodNs] = useState<number>(
    Math.max(1.2, Math.round(baseLongDataDelay * 1.18 * 20) / 20)
  );
  const [clockSkewNs, setClockSkewNs] = useState<number>(0);
  const [sizingFactor, setSizingFactor] = useState<number>(1.0);
  const [holdBuffers, setHoldBuffers] = useState<number>(0);

  useEffect(() => {
    setClockPeriodNs(Math.max(1.2, Math.round(baseLongDataDelay * 1.18 * 20) / 20));
    setClockSkewNs(0);
    setSizingFactor(1.0);
    setHoldBuffers(0);
  }, [baseLongDataDelay, timing.specimenId]);

  const longDelay = baseLongDataDelay * sizingFactor;
  const bufferDelayPerStage = 0.24;
  const shortDelay = baseShortDataDelay + holdBuffers * bufferDelayPerStage;

  const setupRequired = clockPeriodNs + clockSkewNs - tSetup;
  const setupSlack = setupRequired - longDelay;

  const holdRequired = clockSkewNs + tHold;
  const holdSlack = shortDelay - holdRequired;

  const freqMhz = 1000 / clockPeriodNs;
  const setupMet = setupSlack >= 0;
  const holdMet = holdSlack >= 0;

  const applyPreset = (preset: 'nominal' | 'setup_fail' | 'hold_fail' | 'useful_skew') => {
    if (preset === 'nominal') {
      setClockPeriodNs(Math.max(1.2, Math.round(baseLongDataDelay * 1.25 * 20) / 20));
      setClockSkewNs(0);
      setSizingFactor(1.0);
      setHoldBuffers(0);
    } else if (preset === 'setup_fail') {
      setClockPeriodNs(Math.max(0.8, Math.round(baseLongDataDelay * 0.84 * 20) / 20));
      setClockSkewNs(0);
      setSizingFactor(1.0);
      setHoldBuffers(0);
    } else if (preset === 'hold_fail') {
      setClockPeriodNs(Math.max(1.5, Math.round(baseLongDataDelay * 1.3 * 20) / 20));
      setClockSkewNs(Math.min(0.65, Math.round((baseShortDataDelay + 0.14) * 20) / 20));
      setSizingFactor(1.0);
      setHoldBuffers(0);
    } else {
      setClockPeriodNs(Math.max(0.9, Math.round(baseLongDataDelay * 0.94 * 20) / 20));
      setClockSkewNs(Math.min(0.22, Math.round(baseShortDataDelay * 0.5 * 20) / 20));
      setSizingFactor(0.9);
      setHoldBuffers(0);
    }
  };

  return (
    <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[380px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
      {/* Left Control Column */}
      <div className="space-y-5 bg-ds-draft p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
            Engineering Levers
          </span>
          <button
            type="button"
            onClick={() => applyPreset('nominal')}
            className="ds-btn ds-btn-compact"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} />
            Reset
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => applyPreset('setup_fail')}
            className="rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink transition-colors hover:bg-ds-rose"
          >
            Trigger setup fail
          </button>
          <button
            type="button"
            onClick={() => applyPreset('hold_fail')}
            className="rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink transition-colors hover:bg-ds-rose"
          >
            Trigger hold fail
          </button>
          <button
            type="button"
            onClick={() => applyPreset('useful_skew')}
            className="rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-bold text-ds-ink transition-colors hover:bg-ds-mint"
          >
            Apply useful skew
          </button>
        </div>

        <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <label htmlFor="sta-period" className="font-ds-mono font-bold text-ds-ink">
              Target Clock Period
            </label>
            <span className="font-ds-mono font-bold tabular-nums text-ds-mint-deep">
              {clockPeriodNs.toFixed(2)} ns ({freqMhz.toFixed(0)} MHz)
            </span>
          </div>
          <input
            id="sta-period"
            type="range"
            min={Math.max(0.6, +(baseLongDataDelay * 0.6).toFixed(2))}
            max={+(baseLongDataDelay * 2.2).toFixed(2)}
            step={0.05}
            value={clockPeriodNs}
            onChange={(e) => setClockPeriodNs(parseFloat(e.target.value))}
            className="ds-slider mt-2.5 w-full"
          />
          <p className="mt-2 text-xs text-ds-muted">
            Tightening period squeezes setup slack, but notice hold slack is completely unaffected.
          </p>
        </div>

        <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <label htmlFor="sta-skew" className="font-ds-mono font-bold text-ds-ink">
              Clock Skew (Capture - Launch)
            </label>
            <span className="font-ds-mono font-bold tabular-nums text-ds-amber-deep">
              {clockSkewNs >= 0 ? '+' : ''}
              {clockSkewNs.toFixed(2)} ns
            </span>
          </div>
          <input
            id="sta-skew"
            type="range"
            min={-0.6}
            max={0.7}
            step={0.02}
            value={clockSkewNs}
            onChange={(e) => setClockSkewNs(parseFloat(e.target.value))}
            className="ds-slider ds-slider-amber mt-2.5 w-full"
          />
          <p className="mt-2 text-xs text-ds-muted">
            Positive skew delays the capture clock: helps setup, hurts hold. Negative skew does the reverse.
          </p>
        </div>

        <div>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-ds-mono font-bold text-ds-ink">Slow Path Gate Sizing</span>
            <span className="font-ds-mono font-semibold tabular-nums text-ds-muted">
              {longDelay.toFixed(3)} ns
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[
              { f: 1.0, label: '1x Nom' },
              { f: 0.88, label: '2x Up' },
              { f: 0.76, label: '4x Up' },
            ].map((opt) => (
              <button
                key={opt.f}
                type="button"
                onClick={() => setSizingFactor(opt.f)}
                className={`rounded-[9px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold transition-colors ${
                  sizingFactor === opt.f
                    ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                    : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-ds-mono font-bold text-ds-ink">Fast Path Hold Buffers</span>
            <span className="font-ds-mono font-semibold tabular-nums text-ds-muted">
              {shortDelay.toFixed(3)} ns
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {[0, 1, 2].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setHoldBuffers(cnt)}
                className={`rounded-[9px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold transition-colors ${
                  holdBuffers === cnt
                    ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                    : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                }`}
              >
                {cnt === 0 ? 'None' : `+${cnt} buf`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Live Verdict & Equation Panel */}
      <div className="flex flex-col justify-between gap-6 p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div
            className={`rounded-[14px] border-[1.5px] p-4 ${
              setupMet ? 'border-ds-mint-border bg-ds-mint-tint' : 'border-ds-ink-line bg-ds-rose'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-ds-mono text-xs font-bold text-ds-ink">Setup Check (Max Path)</span>
              <span
                className={`ds-badge ${
                  setupMet ? 'bg-ds-mint' : 'bg-ds-sheet'
                }`}
              >
                {setupMet ? (
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-ds-mint-deep" strokeWidth={2} />
                ) : (
                  <AlertTriangle className="mr-1 h-3.5 w-3.5 text-[#991B1B]" strokeWidth={2} />
                )}
                {setupMet ? 'MET' : 'VIOLATED'}
              </span>
            </div>

            <div
              className={`mt-2.5 font-ds-mono text-2xl font-bold tabular-nums ${
                setupMet ? 'text-ds-mint-deep' : 'text-[#991B1B]'
              }`}
            >
              {setupSlack >= 0 ? '+' : ''}
              {setupSlack.toFixed(3)} ns
            </div>

            <p className="mt-1 font-ds-mono text-xs text-ds-muted">
              Path: {baseSetupPath ? `${baseSetupPath.startpoint} -> ${baseSetupPath.endpoint}` : 'Longest carry chain'}
            </p>

            <div className="mt-3 border-t border-ds-line pt-2.5 font-ds-mono text-xs tabular-nums text-ds-ink-body">
              <div>
                Required = {clockPeriodNs.toFixed(2)} + ({clockSkewNs >= 0 ? '+' : ''}
                {clockSkewNs.toFixed(2)}) - {tSetup.toFixed(2)} ={' '}
                <strong className="text-ds-ink">{setupRequired.toFixed(3)} ns</strong>
              </div>
              <div>
                Arrival = <strong className="text-ds-ink">{longDelay.toFixed(3)} ns</strong>
              </div>
            </div>
          </div>

          <div
            className={`rounded-[14px] border-[1.5px] p-4 ${
              holdMet ? 'border-ds-mint-border bg-ds-mint-tint' : 'border-ds-ink-line bg-ds-rose'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-ds-mono text-xs font-bold text-ds-ink">Hold Check (Min Path)</span>
              <span
                className={`ds-badge ${
                  holdMet ? 'bg-ds-mint' : 'bg-ds-sheet'
                }`}
              >
                {holdMet ? (
                  <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-ds-mint-deep" strokeWidth={2} />
                ) : (
                  <AlertTriangle className="mr-1 h-3.5 w-3.5 text-[#991B1B]" strokeWidth={2} />
                )}
                {holdMet ? 'MET' : 'VIOLATED'}
              </span>
            </div>

            <div
              className={`mt-2.5 font-ds-mono text-2xl font-bold tabular-nums ${
                holdMet ? 'text-ds-mint-deep' : 'text-[#991B1B]'
              }`}
            >
              {holdSlack >= 0 ? '+' : ''}
              {holdSlack.toFixed(3)} ns
            </div>

            <p className="mt-1 font-ds-mono text-xs text-ds-muted">
              Path: {baseHoldPath ? `${baseHoldPath.startpoint} -> ${baseHoldPath.endpoint}` : 'Shortest register shift'}
            </p>

            <div className="mt-3 border-t border-ds-line pt-2.5 font-ds-mono text-xs tabular-nums text-ds-ink-body">
              <div>
                Arrival = {baseShortDataDelay.toFixed(3)} + {(holdBuffers * bufferDelayPerStage).toFixed(2)} ={' '}
                <strong className="text-ds-ink">{shortDelay.toFixed(3)} ns</strong>
              </div>
              <div>
                Required = ({clockSkewNs >= 0 ? '+' : ''}
                {clockSkewNs.toFixed(2)}) + {tHold.toFixed(2)} ={' '}
                <strong className="text-ds-ink">{holdRequired.toFixed(3)} ns</strong>
              </div>
            </div>
          </div>
        </div>

        {/* Visual Slack Margin Bars */}
        <div className="space-y-4 rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft p-4">
          <div>
            <div className="mb-1.5 flex justify-between text-xs font-semibold text-ds-muted">
              <span>Slow path arrival vs setup budget</span>
              <span className="font-ds-mono tabular-nums text-ds-ink">
                {longDelay.toFixed(2)} ns / {setupRequired.toFixed(2)} ns
              </span>
            </div>
            <div className="relative h-6 overflow-hidden rounded-[8px] border-[1.5px] border-ds-ink-line bg-ds-sheet">
              <div
                className="absolute inset-y-0 z-10 w-[2px] bg-ds-ink"
                style={{ left: `${Math.min(96, Math.max(8, (setupRequired / (clockPeriodNs * 1.4)) * 100))}%` }}
              />
              <div
                className={`h-full transition-all duration-150 ${setupMet ? 'bg-ds-sky' : 'bg-ds-rose'}`}
                style={{ width: `${Math.min(100, Math.max(4, (longDelay / (clockPeriodNs * 1.4)) * 100))}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex justify-between text-xs font-semibold text-ds-muted">
              <span>Fast path arrival vs hold keep-out boundary</span>
              <span className="font-ds-mono tabular-nums text-ds-ink">
                {shortDelay.toFixed(2)} ns vs &gt;= {holdRequired.toFixed(2)} ns
              </span>
            </div>
            <div className="relative h-6 overflow-hidden rounded-[8px] border-[1.5px] border-ds-ink-line bg-ds-sheet">
              {holdRequired > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-ds-amber"
                  style={{ width: `${Math.min(95, Math.max(2, (holdRequired / 1.4) * 100))}%` }}
                />
              )}
              <div
                className={`absolute inset-y-0 w-2 transition-all duration-150 ${holdMet ? 'bg-ds-mint-deep' : 'bg-[#991B1B]'}`}
                style={{ left: `${Math.min(96, Math.max(2, (shortDelay / 1.4) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="ds-note">
          {!setupMet && !holdMet ? (
            <strong className="text-[#991B1B]">
              Both setup and hold are failing. Upsize slow gates or relax the clock period for setup, and insert a delay buffer on the fast path for hold.
            </strong>
          ) : !setupMet ? (
            <strong className="text-[#991B1B]">
              Setup violation: you can still rescue a real chip with a setup bug after fabrication by lowering the clock frequency, or fix it pre-tapeout by upsizing slow cells or adding useful positive skew.
            </strong>
          ) : !holdMet ? (
            <strong className="text-[#991B1B]">
              Hold violation: slowing down the clock will NEVER fix a hold failure because launch and capture happen on the same edge. You must add delay buffers on the fast path or reduce positive clock skew before tapeout.
            </strong>
          ) : (
            <span>
              Both checks pass. Try pushing <strong>Target Clock Period</strong> lower until setup fails, then test whether slowing the clock fixes a <strong>Hold violation</strong> (it cannot).
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
