import { useState } from 'react';
import type { TimingPath, TimingPathStage } from '../types/chip';
import { ACCENTS, INK, SURFACES } from '../design-system';

interface TimingPathSchematicProps {
  path: TimingPath;
}

const STAGE_STYLE: Record<
  TimingPathStage['kind'],
  { fill: string; stroke: string; badge: string; label: string }
> = {
  port: { fill: SURFACES.draft, stroke: SURFACES.inkLine, badge: INK.muted, label: 'Port' },
  clock: { fill: ACCENTS.violetBg, stroke: '#5B47C7', badge: INK.violetLabel, label: 'Clock Buffer' },
  launch_ff: { fill: ACCENTS.amber, stroke: SURFACES.inkLine, badge: INK.primary, label: 'Launch FF' },
  comb: { fill: ACCENTS.sky, stroke: SURFACES.inkLine, badge: INK.skyLabel, label: 'Logic Gate' },
  capture_ff: { fill: ACCENTS.mint, stroke: SURFACES.inkLine, badge: INK.primary, label: 'Capture FF' },
};

export function TimingPathSchematic({ path }: TimingPathSchematicProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const stages = path.stages;
  const nodeW = 132;
  const nodeH = 68;
  const gapX = 38;
  const padX = 24;
  const svgW = Math.max(780, padX * 2 + stages.length * nodeW + Math.max(0, stages.length - 1) * gapX);
  const svgH = 158;

  const isSetup = path.kind === 'setup';
  const captureEdge = isSetup ? path.clockPeriodNs + path.captureClockNs : path.captureClockNs;
  const maxT = Math.max(
    path.clockPeriodNs * 1.15,
    path.dataArrivalNs * 1.25,
    captureEdge + 0.8,
    1.5
  );
  const wfW = 860;
  const wfLeft = 140;
  const wfRight = wfW - 28;
  const toTimeX = (t: number) => wfLeft + (Math.max(0, t) / maxT) * (wfRight - wfLeft);

  const selectedStage = selectedIdx !== null ? stages[selectedIdx] : null;
  const met = path.slackNs >= 0;

  const launchStart = path.launchClockNs;
  const dataSegments = stages
    .map((st, idx) => ({ st, idx }))
    .filter(({ st }) => st.kind === 'launch_ff' || st.kind === 'comb' || st.kind === 'capture_ff');

  return (
    <div className="space-y-6 p-5">
      {/* Part A: Gate-by-Gate Logic Path Schematic */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[13px] font-semibold text-ds-muted">
            Gate-level path topology ({path.logicLevels} combinational stage{path.logicLevels === 1 ? '' : 's'}) - click any cell to inspect pin delay and slew
          </div>
          <div className="flex flex-wrap items-center gap-3 font-ds-mono text-xs text-ds-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-violet-bg" />
              Clock tree
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-amber" />
              Launch FF
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-sky" />
              Combinational
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-mint" />
              Capture FF
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft">
          <svg
            width={svgW}
            height={svgH}
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="block"
            role="img"
            aria-label={`Timing path schematic from ${path.startpoint} to ${path.endpoint}`}
          >
            <defs>
              <marker
                id="wire-arrow"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 7 4 L 0 7 z" fill={SURFACES.inkLine} />
              </marker>
            </defs>

            {stages.slice(0, -1).map((st, idx) => {
              const x1 = padX + idx * (nodeW + gapX) + nodeW;
              const x2 = x1 + gapX - 2;
              const y = 68;
              return (
                <g key={`edge-${idx}`}>
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke={SURFACES.inkLine}
                    strokeWidth="1.6"
                    markerEnd="url(#wire-arrow)"
                  />
                  {st.capPf > 0 && (
                    <text
                      x={(x1 + x2) * 0.5}
                      y={y - 8}
                      textAnchor="middle"
                      fill={INK.muted}
                      fontSize="11.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {(st.capPf * 1000).toFixed(1)}fF
                    </text>
                  )}
                </g>
              );
            })}

            {stages.map((st, idx) => {
              const x = padX + idx * (nodeW + gapX);
              const y = 34;
              const style = STAGE_STYLE[st.kind];
              const isSelected = selectedIdx === idx;
              const isFF = st.kind === 'launch_ff' || st.kind === 'capture_ff';

              return (
                <g
                  key={`${st.pin}-${idx}`}
                  onClick={() => setSelectedIdx(isSelected ? null : idx)}
                  className="cursor-pointer"
                >
                  <rect
                    x={x}
                    y={y + 2}
                    width={nodeW}
                    height={nodeH}
                    rx={9}
                    fill={SURFACES.inkLine}
                    opacity={isSelected ? 1 : 0.25}
                  />
                  <rect
                    x={x}
                    y={y}
                    width={nodeW}
                    height={nodeH}
                    rx={9}
                    fill={style.fill}
                    stroke={SURFACES.inkLine}
                    strokeWidth={isSelected ? 2.4 : 1.6}
                  />

                  {isFF && (
                    <path
                      d={`M ${x} ${y + nodeH - 18} L ${x + 9} ${y + nodeH - 12} L ${x} ${y + nodeH - 6}`}
                      fill="none"
                      stroke={SURFACES.inkLine}
                      strokeWidth="1.6"
                    />
                  )}

                  <text
                    x={x + 10}
                    y={y + 19}
                    fill={style.badge}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {st.shortCell.slice(0, 12)}
                  </text>

                  <text
                    x={x + 10}
                    y={y + 37}
                    fill={INK.primary}
                    fontSize="11.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {st.instanceName.length > 12 ? `${st.instanceName.slice(0, 11)}...` : st.instanceName}
                  </text>

                  <text
                    x={x + 10}
                    y={y + 56}
                    fill={INK.body}
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    +{st.delayNs.toFixed(3)}ns
                  </text>

                  <text
                    x={x + nodeW * 0.5}
                    y={y - 9}
                    textAnchor="middle"
                    fill={INK.muted}
                    fontSize="11.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {idx + 1}. {style.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {selectedStage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border-[1.5px] border-ds-ink-line bg-ds-mint-tint px-4 py-3 text-xs">
            <div className="space-x-3">
              <span className="font-ds-mono font-bold text-ds-ink">{selectedStage.pin}</span>
              <span className="font-ds-mono text-ds-muted">{selectedStage.cellType || 'Primary Port'}</span>
              {selectedStage.netName && (
                <span className="text-ds-muted">
                  net <span className="font-ds-mono font-semibold text-ds-ink">{selectedStage.netName}</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 font-ds-mono font-semibold tabular-nums text-ds-ink">
              <span>delay +{selectedStage.delayNs.toFixed(4)} ns</span>
              <span>arrival {selectedStage.arrivalNs.toFixed(4)} ns</span>
              <span>slew {selectedStage.slewNs.toFixed(4)} ns</span>
              <span>load {(selectedStage.capPf * 1000).toFixed(2)} fF</span>
              <span>fanout {selectedStage.fanout}</span>
              {typeof selectedStage.xUm === 'number' && typeof selectedStage.yUm === 'number' && (
                <span className="text-ds-muted">
                  ({selectedStage.xUm.toFixed(1)}, {selectedStage.yUm.toFixed(1)} um)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Part B: Synchronized Launch / Data / Capture Waveform Timeline */}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[13px] font-semibold text-ds-muted">
            {isSetup
              ? 'Setup timing budget: data launched at cycle 0 must settle before capture clock edge minus library setup time'
              : 'Hold timing budget: new data launched at cycle 0 must NOT arrive before capture clock edge plus library hold time'}
          </div>
          <span
            className={`ds-badge tabular-nums ${
              met ? 'bg-ds-mint' : 'bg-ds-rose'
            }`}
          >
            {isSetup ? 'Setup' : 'Hold'} Slack: {path.slackNs >= 0 ? '+' : ''}
            {path.slackNs.toFixed(4)} ns ({met ? 'MET' : 'VIOLATED'})
          </span>
        </div>

        <div className="overflow-x-auto rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft p-3">
          <svg
            viewBox={`0 0 ${wfW} 204`}
            className="block w-full min-w-[680px]"
            role="img"
            aria-label="Clock and data arrival timing waveform"
          >
            {Array.from({ length: 7 }, (_, i) => {
              const t = (maxT * i) / 6;
              const x = toTimeX(t);
              return (
                <g key={i}>
                  <line x1={x} y1={16} x2={x} y2={170} stroke={SURFACES.grid2d} strokeWidth="1.2" />
                  <text
                    x={x}
                    y={190}
                    textAnchor="middle"
                    fill={INK.muted}
                    fontSize="11.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.toFixed(2)} ns
                  </text>
                </g>
              );
            })}

            <text x={12} y={42} fill={INK.primary} fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              Launch CLK
            </text>
            <text x={12} y={58} fill={INK.muted} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
              +{path.launchClockNs.toFixed(3)} ns
            </text>
            <path
              d={`M ${wfLeft} 52 L ${toTimeX(path.launchClockNs)} 52 L ${toTimeX(path.launchClockNs)} 28 L ${toTimeX(path.launchClockNs + path.clockPeriodNs * 0.5)} 28 L ${toTimeX(path.launchClockNs + path.clockPeriodNs * 0.5)} 52 L ${wfRight} 52`}
              fill="none"
              stroke="#5B47C7"
              strokeWidth="2.2"
            />
            <line
              x1={toTimeX(path.launchClockNs)}
              y1={22}
              x2={toTimeX(path.launchClockNs)}
              y2={166}
              stroke="#5B47C7"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.65"
            />

            <text x={12} y={92} fill={INK.primary} fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              Data Arrival
            </text>
            <text x={12} y={108} fill={INK.muted} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
              {path.dataArrivalNs.toFixed(3)} ns
            </text>

            {dataSegments.map(({ st, idx }, segIdx) => {
              const prevArr = segIdx === 0 ? launchStart : dataSegments[segIdx - 1].st.arrivalNs;
              const xStart = toTimeX(prevArr);
              const xEnd = toTimeX(st.arrivalNs);
              const w = Math.max(3, xEnd - xStart);
              const isSel = selectedIdx === idx;
              const fill =
                st.kind === 'launch_ff'
                  ? ACCENTS.amber
                  : st.kind === 'capture_ff'
                    ? ACCENTS.mint
                    : segIdx % 2 === 0
                      ? ACCENTS.sky
                      : '#9ACBF9';
              return (
                <g key={`seg-${idx}`} onClick={() => setSelectedIdx(idx)} className="cursor-pointer">
                  <rect
                    x={xStart}
                    y={78}
                    width={w}
                    height={28}
                    rx={4}
                    fill={fill}
                    opacity={selectedIdx === null || isSel ? 0.96 : 0.4}
                    stroke={SURFACES.inkLine}
                    strokeWidth="1.4"
                  />
                  {w > 46 && (
                    <text
                      x={xStart + w * 0.5}
                      y={96}
                      textAnchor="middle"
                      fill={INK.primary}
                      fontSize="11.5"
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {st.shortCell.slice(0, 6)}
                    </text>
                  )}
                </g>
              );
            })}

            <line
              x1={toTimeX(path.dataArrivalNs)}
              y1={72}
              x2={toTimeX(path.dataArrivalNs)}
              y2={166}
              stroke={INK.skyLabel}
              strokeWidth="2"
            />

            <text x={12} y={144} fill={INK.primary} fontSize="12" fontWeight="700" fontFamily="JetBrains Mono, monospace">
              Capture CLK
            </text>
            <text x={12} y={160} fill={INK.muted} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
              {captureEdge.toFixed(3)} ns
            </text>
            <path
              d={`M ${wfLeft} 152 L ${toTimeX(captureEdge)} 152 L ${toTimeX(captureEdge)} 128 L ${Math.min(wfRight, toTimeX(captureEdge + path.clockPeriodNs * 0.45))} 128 L ${Math.min(wfRight, toTimeX(captureEdge + path.clockPeriodNs * 0.45))} 152 L ${wfRight} 152`}
              fill="none"
              stroke={ACCENTS.mintDeep}
              strokeWidth="2.2"
            />

            {isSetup ? (
              <rect
                x={toTimeX(path.dataRequiredNs)}
                y={124}
                width={Math.max(5, toTimeX(captureEdge) - toTimeX(path.dataRequiredNs))}
                height={32}
                fill={ACCENTS.amber}
                stroke={SURFACES.inkLine}
                strokeWidth="1.4"
                opacity="0.88"
              />
            ) : (
              <rect
                x={toTimeX(captureEdge)}
                y={124}
                width={Math.max(5, toTimeX(path.dataRequiredNs) - toTimeX(captureEdge))}
                height={32}
                fill={ACCENTS.amber}
                stroke={SURFACES.inkLine}
                strokeWidth="1.4"
                opacity="0.88"
              />
            )}

            <line
              x1={toTimeX(path.dataRequiredNs)}
              y1={72}
              x2={toTimeX(path.dataRequiredNs)}
              y2={166}
              stroke={met ? ACCENTS.mintDeep : '#991B1B'}
              strokeWidth="2"
              strokeDasharray="4 2"
            />

            {(() => {
              const xA = toTimeX(path.dataArrivalNs);
              const xR = toTimeX(path.dataRequiredNs);
              const leftX = Math.min(xA, xR);
              const rightX = Math.max(xA, xR);
              const midX = (leftX + rightX) * 0.5;
              const labelX = Math.min(wfRight - 66, Math.max(wfLeft + 66, midX));
              return (
                <g>
                  <rect
                    x={leftX}
                    y={108}
                    width={Math.max(4, rightX - leftX)}
                    height={17}
                    rx={3}
                    fill={met ? ACCENTS.mint : ACCENTS.rose}
                    stroke={SURFACES.inkLine}
                    strokeWidth="1.2"
                  />
                  <text
                    x={labelX}
                    y={120}
                    textAnchor="middle"
                    fill={INK.primary}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    slack {path.slackNs >= 0 ? '+' : ''}
                    {path.slackNs.toFixed(3)}ns
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>
      </div>
    </div>
  );
}
