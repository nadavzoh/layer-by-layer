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

  // Interactive engineering levers
  const [clockPeriodNs, setClockPeriodNs] = useState<number>(
    Math.max(1.2, Math.round(baseLongDataDelay * 1.18 * 20) / 20)
  );
  const [clockSkewNs, setClockSkewNs] = useState<number>(0);
  const [sizingFactor, setSizingFactor] = useState<number>(1.0); // 1.0 = nominal, 0.78 = upsized faster cells
  const [holdBuffers, setHoldBuffers] = useState<number>(0); // 0, 1, or 2 delay buffers on short path

  useEffect(() => {
    setClockPeriodNs(Math.max(1.2, Math.round(baseLongDataDelay * 1.18 * 20) / 20));
    setClockSkewNs(0);
    setSizingFactor(1.0);
    setHoldBuffers(0);
  }, [baseLongDataDelay, timing.specimenId]);

  const longDelay = baseLongDataDelay * sizingFactor;
  const bufferDelayPerStage = 0.24;
  const shortDelay = baseShortDataDelay + holdBuffers * bufferDelayPerStage;

  // Exact textbook + OpenSTA signoff equations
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
      // Useful skew: small positive skew fixes tight setup without breaking hold
      setClockPeriodNs(Math.max(0.9, Math.round(baseLongDataDelay * 0.94 * 20) / 20));
      setClockSkewNs(Math.min(0.22, Math.round(baseShortDataDelay * 0.5 * 20) / 20));
      setSizingFactor(0.9);
      setHoldBuffers(0);
    }
  };

  return (
    <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[360px_1fr] lg:divide-x lg:divide-y-0">
      {/* Left Control Column */}
      <div className="space-y-5 bg-[#FAF9F6] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#525866]">
            Engineering Levers
          </span>
          <button
            type="button"
            onClick={() => applyPreset('nominal')}
            className="inline-flex items-center gap-1 text-xs text-[#525866] hover:text-[#17191C]"
          >
            <RotateCcw className="h-3 w-3" strokeWidth={1.7} />
            Reset
          </button>
        </div>

        {/* Scenario Quick Triggers */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset('setup_fail')}
            className="rounded border border-[#DFDCD4] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#17191C] hover:border-[#DC2626] hover:text-[#DC2626]"
          >
            Trigger setup violation
          </button>
          <button
            type="button"
            onClick={() => applyPreset('hold_fail')}
            className="rounded border border-[#DFDCD4] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#17191C] hover:border-[#DC2626] hover:text-[#DC2626]"
          >
            Trigger hold violation
          </button>
          <button
            type="button"
            onClick={() => applyPreset('useful_skew')}
            className="rounded border border-[#DFDCD4] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#17191C] hover:border-[#1D5BFF] hover:text-[#1D5BFF]"
          >
            Apply useful skew
          </button>
        </div>

        {/* Lever 1: Clock Period */}
        <div>
          <div className="flex items-baseline justify-between text-[13px]">
            <label htmlFor="sta-period" className="font-medium text-[#17191C]">
              Target Clock Period
            </label>
            <span className="font-mono text-xs tabular-nums text-[#1D5BFF]">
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
            className="monograph-slider mt-2 w-full"
          />
          <p className="mt-1 text-[12px] text-[#525866]">
            Tightening period squeezes setup slack, but notice hold slack is completely unaffected.
          </p>
        </div>

        {/* Lever 2: Clock Skew */}
        <div>
          <div className="flex items-baseline justify-between text-[13px]">
            <label htmlFor="sta-skew" className="font-medium text-[#17191C]">
              Clock Skew (Capture - Launch)
            </label>
            <span className="font-mono text-xs tabular-nums text-[#17191C]">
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
            className="monograph-slider mt-2 w-full"
          />
          <p className="mt-1 text-[12px] text-[#525866]">
            Positive skew delays the capture clock: helps setup, hurts hold. Negative skew does the reverse.
          </p>
        </div>

        {/* Lever 3: Gate Upsizing / Drive Strength */}
        <div>
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="font-medium text-[#17191C]">Slow Path Gate Sizing</span>
            <span className="font-mono text-xs tabular-nums text-[#525866]">
              {longDelay.toFixed(3)} ns
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {[
              { f: 1.0, label: 'Nominal (1x)' },
              { f: 0.88, label: 'Upsize (2x)' },
              { f: 0.76, label: 'Upsize (4x)' },
            ].map((opt) => (
              <button
                key={opt.f}
                type="button"
                onClick={() => setSizingFactor(opt.f)}
                className={`rounded border px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                  sizingFactor === opt.f
                    ? 'border-[#1D5BFF] bg-[#EDF2FF] text-[#1D5BFF]'
                    : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lever 4: Hold Delay Buffers */}
        <div>
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="font-medium text-[#17191C]">Fast Path Hold Buffers</span>
            <span className="font-mono text-xs tabular-nums text-[#525866]">
              {shortDelay.toFixed(3)} ns
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setHoldBuffers(cnt)}
                className={`rounded border px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                  holdBuffers === cnt
                    ? 'border-[#1D5BFF] bg-[#EDF2FF] text-[#1D5BFF]'
                    : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                }`}
              >
                {cnt === 0 ? 'None' : `+${cnt} dlybuf`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Live Verdict & Equation Panel */}
      <div className="flex flex-col justify-between gap-6 p-6">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {/* Setup Check Card */}
          <div
            className={`rounded-md border p-4 ${
              setupMet ? 'border-[#BBF7D0] bg-[#F7FEF9]' : 'border-[#FECACA] bg-[#FEF2F2]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#17191C]">Setup Check (Max Path)</span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
                  setupMet ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {setupMet ? (
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.8} />
                )}
                {setupMet ? 'MET' : 'VIOLATED'}
              </span>
            </div>

            <div
              className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                setupMet ? 'text-[#15803D]' : 'text-[#DC2626]'
              }`}
            >
              {setupSlack >= 0 ? '+' : ''}
              {setupSlack.toFixed(3)} ns
            </div>

            <p className="mt-1 font-mono text-[11px] text-[#525866]">
              Path: {baseSetupPath ? `${baseSetupPath.startpoint} -> ${baseSetupPath.endpoint}` : 'Longest carry chain'}
            </p>

            <div className="mt-3 border-t border-[#E5E2DC]/80 pt-2.5 font-mono text-[11.5px] tabular-nums text-[#525866]">
              <div>Required = {clockPeriodNs.toFixed(2)} + ({clockSkewNs >= 0 ? '+' : ''}{clockSkewNs.toFixed(2)}) - {tSetup.toFixed(2)} = <strong className="text-[#17191C]">{setupRequired.toFixed(3)} ns</strong></div>
              <div>Arrival  = <strong className="text-[#17191C]">{longDelay.toFixed(3)} ns</strong></div>
            </div>
          </div>

          {/* Hold Check Card */}
          <div
            className={`rounded-md border p-4 ${
              holdMet ? 'border-[#BBF7D0] bg-[#F7FEF9]' : 'border-[#FECACA] bg-[#FEF2F2]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-[#17191C]">Hold Check (Min Path)</span>
              <span
                className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
                  holdMet ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {holdMet ? (
                  <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.8} />
                )}
                {holdMet ? 'MET' : 'VIOLATED'}
              </span>
            </div>

            <div
              className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
                holdMet ? 'text-[#15803D]' : 'text-[#DC2626]'
              }`}
            >
              {holdSlack >= 0 ? '+' : ''}
              {holdSlack.toFixed(3)} ns
            </div>

            <p className="mt-1 font-mono text-[11px] text-[#525866]">
              Path: {baseHoldPath ? `${baseHoldPath.startpoint} -> ${baseHoldPath.endpoint}` : 'Shortest register shift'}
            </p>

            <div className="mt-3 border-t border-[#E5E2DC]/80 pt-2.5 font-mono text-[11.5px] tabular-nums text-[#525866]">
              <div>Arrival  = {baseShortDataDelay.toFixed(3)} + {(holdBuffers * bufferDelayPerStage).toFixed(2)} = <strong className="text-[#17191C]">{shortDelay.toFixed(3)} ns</strong></div>
              <div>Required = ({clockSkewNs >= 0 ? '+' : ''}{clockSkewNs.toFixed(2)}) + {tHold.toFixed(2)} = <strong className="text-[#17191C]">{holdRequired.toFixed(3)} ns</strong></div>
            </div>
          </div>
        </div>

        {/* Visual Slack Margin Bars */}
        <div className="space-y-4 rounded-md border border-[#E5E2DC] bg-[#FAF9F6] p-4">
          <div>
            <div className="mb-1 flex justify-between text-xs text-[#525866]">
              <span>Slow path arrival vs setup budget</span>
              <span className="font-mono tabular-nums">
                {longDelay.toFixed(2)} ns / {setupRequired.toFixed(2)} ns
              </span>
            </div>
            <div className="relative h-6 overflow-hidden rounded bg-[#E8E5DD]">
              {/* Required mark */}
              <div
                className="absolute inset-y-0 z-10 w-0.5 bg-[#17191C]"
                style={{ left: `${Math.min(96, Math.max(8, (setupRequired / (clockPeriodNs * 1.4)) * 100))}%` }}
              />
              {/* Arrival bar */}
              <div
                className={`h-full transition-all duration-150 ${setupMet ? 'bg-[#1D5BFF]' : 'bg-[#DC2626]'}`}
                style={{ width: `${Math.min(100, Math.max(4, (longDelay / (clockPeriodNs * 1.4)) * 100))}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs text-[#525866]">
              <span>Fast path arrival vs hold keep-out boundary</span>
              <span className="font-mono tabular-nums">
                {shortDelay.toFixed(2)} ns vs &gt;= {holdRequired.toFixed(2)} ns
              </span>
            </div>
            <div className="relative h-6 overflow-hidden rounded bg-[#E8E5DD]">
              {/* Forbidden hold zone */}
              {holdRequired > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-[#FDE68A]"
                  style={{ width: `${Math.min(95, Math.max(2, (holdRequired / 1.4) * 100))}%` }}
                />
              )}
              {/* Fast arrival marker */}
              <div
                className={`absolute inset-y-0 w-1.5 transition-all duration-150 ${holdMet ? 'bg-[#15803D]' : 'bg-[#DC2626]'}`}
                style={{ left: `${Math.min(96, Math.max(2, (shortDelay / 1.4) * 100))}%` }}
              />
            </div>
          </div>
        </div>

        {/* Takeaway callout */}
        <p className="text-[13.5px] leading-relaxed text-[#525866]">
          {!setupMet && !holdMet ? (
            <strong className="text-[#DC2626]">
              Both setup and hold are failing. Upsize slow gates or relax the clock period for setup, and insert a delay buffer on the fast path for hold.
            </strong>
          ) : !setupMet ? (
            <strong className="text-[#DC2626]">
              Setup violation: you can still rescue a real chip with a setup bug after fabrication by lowering the clock frequency, or fix it pre-tapeout by upsizing slow cells or adding useful positive skew.
            </strong>
          ) : !holdMet ? (
            <strong className="text-[#DC2626]">
              Hold violation: slowing down the clock will NEVER fix a hold failure because launch and capture happen on the same edge. You must add delay buffers on the fast path or reduce positive clock skew before tapeout.
            </strong>
          ) : (
            <span>
              Both checks pass. Try pushing <strong>Target Clock Period</strong> lower until setup fails, then test whether slowing the clock fixes a <strong>Hold violation</strong> (it cannot).
            </span>
          )}
        </p>
      </div>
    </div>
  );
}
