import { useState } from 'react';
import type { TimingPath, TimingPathStage } from '../types/chip';

interface TimingPathSchematicProps {
  path: TimingPath;
}

const STAGE_STYLE: Record<
  TimingPathStage['kind'],
  { fill: string; stroke: string; badge: string; label: string }
> = {
  port: { fill: '#F3F1EC', stroke: '#757C8A', badge: '#525866', label: 'Port' },
  clock: { fill: '#F3EEFF', stroke: '#7C3AED', badge: '#6D28D9', label: 'Clock Buffer' },
  launch_ff: { fill: '#FEF9C3', stroke: '#B45309', badge: '#92400E', label: 'Launch FF' },
  comb: { fill: '#EDF2FF', stroke: '#1D5BFF', badge: '#1E40AF', label: 'Logic Gate' },
  capture_ff: { fill: '#ECFDF3', stroke: '#15803D', badge: '#166534', label: 'Capture FF' },
};

export function TimingPathSchematic({ path }: TimingPathSchematicProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const stages = path.stages;
  const nodeW = 124;
  const nodeH = 62;
  const gapX = 36;
  const padX = 22;
  const svgW = Math.max(760, padX * 2 + stages.length * nodeW + Math.max(0, stages.length - 1) * gapX);
  const svgH = 148;

  // Waveform timeline scaling
  const isSetup = path.kind === 'setup';
  const captureEdge = isSetup ? path.clockPeriodNs + path.captureClockNs : path.captureClockNs;
  const maxT = Math.max(
    path.clockPeriodNs * 1.15,
    path.dataArrivalNs * 1.25,
    captureEdge + 0.8,
    1.5
  );
  const wfW = 860;
  const wfLeft = 132;
  const wfRight = wfW - 28;
  const toTimeX = (t: number) => wfLeft + (Math.max(0, t) / maxT) * (wfRight - wfLeft);

  const selectedStage = selectedIdx !== null ? stages[selectedIdx] : null;
  const met = path.slackNs >= 0;

  // Data-path stages only (from launch FF to capture FF) for waterfall segments
  const launchStart = path.launchClockNs;
  const dataSegments = stages
    .map((st, idx) => ({ st, idx }))
    .filter(({ st }) => st.kind === 'launch_ff' || st.kind === 'comb' || st.kind === 'capture_ff');

  return (
    <div className="space-y-6 p-5">
      {/* Part A: Gate-by-Gate Logic Path Schematic */}
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[12.5px] font-medium text-[#525866]">
            Gate-level path topology ({path.logicLevels} combinational stage{path.logicLevels === 1 ? '' : 's'}) - click any cell to inspect pin delay and slew
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[#525866]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-[#7C3AED] bg-[#F3EEFF]" />
              Clock tree
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-[#B45309] bg-[#FEF9C3]" />
              Launch FF
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-[#1D5BFF] bg-[#EDF2FF]" />
              Combinational
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs border border-[#15803D] bg-[#ECFDF3]" />
              Capture FF
            </span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-[#E5E2DC] bg-[#FAF9F6]">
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
                <path d="M 0 1 L 7 4 L 0 7 z" fill="#757C8A" />
              </marker>
            </defs>

            {/* Connecting wires */}
            {stages.slice(0, -1).map((st, idx) => {
              const x1 = padX + idx * (nodeW + gapX) + nodeW;
              const x2 = x1 + gapX - 2;
              const y = 62;
              return (
                <g key={`edge-${idx}`}>
                  <line
                    x1={x1}
                    y1={y}
                    x2={x2}
                    y2={y}
                    stroke="#8A919E"
                    strokeWidth="1.5"
                    markerEnd="url(#wire-arrow)"
                  />
                  {st.capPf > 0 && (
                    <text
                      x={(x1 + x2) * 0.5}
                      y={y - 7}
                      textAnchor="middle"
                      fill="#757C8A"
                      fontSize="9.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {(st.capPf * 1000).toFixed(1)}fF
                    </text>
                  )}
                </g>
              );
            })}

            {/* Cell Nodes */}
            {stages.map((st, idx) => {
              const x = padX + idx * (nodeW + gapX);
              const y = 31;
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
                    y={y}
                    width={nodeW}
                    height={nodeH}
                    rx={6}
                    fill={style.fill}
                    stroke={isSelected ? '#17191C' : style.stroke}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                  />

                  {/* Flip-flop clock triangle indicator */}
                  {isFF && (
                    <path
                      d={`M ${x} ${y + nodeH - 16} L ${x + 8} ${y + nodeH - 11} L ${x} ${y + nodeH - 6}`}
                      fill="none"
                      stroke={style.stroke}
                      strokeWidth="1.3"
                    />
                  )}

                  {/* Cell master label */}
                  <text
                    x={x + 10}
                    y={y + 18}
                    fill={style.badge}
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {st.shortCell.slice(0, 14)}
                  </text>

                  {/* Pin / instance short name */}
                  <text
                    x={x + 10}
                    y={y + 34}
                    fill="#17191C"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {(st.instanceName.length > 14 ? `${st.instanceName.slice(0, 13)}...` : st.instanceName)}
                  </text>

                  {/* Delay + arrival footer */}
                  <text
                    x={x + 10}
                    y={y + 51}
                    fill="#525866"
                    fontSize="10"
                    fontWeight="500"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    +{st.delayNs.toFixed(3)}ns ({st.arrivalNs.toFixed(2)})
                  </text>

                  {/* Stage index tag above */}
                  <text
                    x={x + nodeW * 0.5}
                    y={y - 7}
                    textAnchor="middle"
                    fill="#757C8A"
                    fontSize="9.5"
                    fontFamily="IBM Plex Sans, sans-serif"
                  >
                    {idx + 1}. {style.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Stage Inspector Strip */}
        {selectedStage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-md border border-[#DAD6CC] bg-[#FAF9F6] px-4 py-2.5 text-xs">
            <div className="space-x-3">
              <span className="font-mono font-semibold text-[#17191C]">{selectedStage.pin}</span>
              <span className="font-mono text-[#525866]">{selectedStage.cellType || 'Primary Port'}</span>
              {selectedStage.netName && (
                <span className="text-[#525866]">
                  net <span className="font-mono text-[#17191C]">{selectedStage.netName}</span>
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[#17191C]">
              <span>delay +{selectedStage.delayNs.toFixed(4)} ns</span>
              <span>arrival {selectedStage.arrivalNs.toFixed(4)} ns</span>
              <span>slew {selectedStage.slewNs.toFixed(4)} ns</span>
              <span>load {(selectedStage.capPf * 1000).toFixed(2)} fF</span>
              <span>fanout {selectedStage.fanout}</span>
              {typeof selectedStage.xUm === 'number' && typeof selectedStage.yUm === 'number' && (
                <span className="text-[#525866]">
                  ({selectedStage.xUm.toFixed(1)}, {selectedStage.yUm.toFixed(1)} um)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Part B: Synchronized Launch / Data / Capture Waveform Timeline */}
      <div>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <div className="text-[12.5px] font-medium text-[#525866]">
            {isSetup
              ? 'Setup timing budget: data launched at cycle 0 must settle before capture clock edge minus library setup time'
              : 'Hold timing budget: new data launched at cycle 0 must NOT arrive before capture clock edge plus library hold time'}
          </div>
          <div
            className={`font-mono text-xs font-semibold tabular-nums ${
              met ? 'text-[#15803D]' : 'text-[#DC2626]'
            }`}
          >
            {isSetup ? 'Setup' : 'Hold'} Slack: {path.slackNs >= 0 ? '+' : ''}
            {path.slackNs.toFixed(4)} ns ({met ? 'MET' : 'VIOLATED'})
          </div>
        </div>

        <div className="overflow-x-auto rounded-md border border-[#E5E2DC] bg-white p-2">
          <svg
            viewBox={`0 0 ${wfW} 196`}
            className="block w-full min-w-[680px]"
            role="img"
            aria-label="Clock and data arrival timing waveform"
          >
            {/* Time axis ticks */}
            {Array.from({ length: 7 }, (_, i) => {
              const t = (maxT * i) / 6;
              const x = toTimeX(t);
              return (
                <g key={i}>
                  <line x1={x} y1={16} x2={x} y2={166} stroke="#EFECE6" strokeWidth="1" />
                  <text
                    x={x}
                    y={184}
                    textAnchor="middle"
                    fill="#757C8A"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {t.toFixed(2)} ns
                  </text>
                </g>
              );
            })}

            {/* Row 1: Launch Clock */}
            <text x={12} y={42} fill="#17191C" fontSize="11.5" fontWeight="500">
              Launch CLK
            </text>
            <text x={12} y={55} fill="#757C8A" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              +{path.launchClockNs.toFixed(3)} ns
            </text>
            <path
              d={`M ${wfLeft} 50 L ${toTimeX(path.launchClockNs)} 50 L ${toTimeX(path.launchClockNs)} 28 L ${toTimeX(path.launchClockNs + path.clockPeriodNs * 0.5)} 28 L ${toTimeX(path.launchClockNs + path.clockPeriodNs * 0.5)} 50 L ${wfRight} 50`}
              fill="none"
              stroke="#7C3AED"
              strokeWidth="1.8"
            />
            <line
              x1={toTimeX(path.launchClockNs)}
              y1={22}
              x2={toTimeX(path.launchClockNs)}
              y2={162}
              stroke="#7C3AED"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.55"
            />

            {/* Row 2: Data Propagation Segments */}
            <text x={12} y={92} fill="#17191C" fontSize="11.5" fontWeight="500">
              Data Arrival
            </text>
            <text x={12} y={105} fill="#757C8A" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              {path.dataArrivalNs.toFixed(3)} ns
            </text>

            {/* Stacked stage delay bars */}
            {dataSegments.map(({ st, idx }, segIdx) => {
              const prevArr = segIdx === 0 ? launchStart : dataSegments[segIdx - 1].st.arrivalNs;
              const xStart = toTimeX(prevArr);
              const xEnd = toTimeX(st.arrivalNs);
              const w = Math.max(2, xEnd - xStart);
              const isSel = selectedIdx === idx;
              const fill =
                st.kind === 'launch_ff'
                  ? '#F59E0B'
                  : st.kind === 'capture_ff'
                    ? '#15803D'
                    : segIdx % 2 === 0
                      ? '#1D5BFF'
                      : '#4F82FF';
              return (
                <g key={`seg-${idx}`} onClick={() => setSelectedIdx(idx)} className="cursor-pointer">
                  <rect
                    x={xStart}
                    y={78}
                    width={w}
                    height={26}
                    rx={2}
                    fill={fill}
                    opacity={selectedIdx === null || isSel ? 0.9 : 0.35}
                    stroke="#FFFFFF"
                    strokeWidth="0.8"
                  />
                  {w > 34 && (
                    <text
                      x={xStart + w * 0.5}
                      y={95}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="9.5"
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {st.shortCell.slice(0, 7)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Data Arrival vertical line */}
            <line
              x1={toTimeX(path.dataArrivalNs)}
              y1={72}
              x2={toTimeX(path.dataArrivalNs)}
              y2={162}
              stroke="#1D5BFF"
              strokeWidth="1.6"
            />

            {/* Row 3: Capture Clock + Setup/Hold Keep-out Window */}
            <text x={12} y={142} fill="#17191C" fontSize="11.5" fontWeight="500">
              Capture CLK
            </text>
            <text x={12} y={155} fill="#757C8A" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              {captureEdge.toFixed(3)} ns
            </text>
            <path
              d={`M ${wfLeft} 150 L ${toTimeX(captureEdge)} 150 L ${toTimeX(captureEdge)} 128 L ${Math.min(wfRight, toTimeX(captureEdge + path.clockPeriodNs * 0.45))} 128 L ${Math.min(wfRight, toTimeX(captureEdge + path.clockPeriodNs * 0.45))} 150 L ${wfRight} 150`}
              fill="none"
              stroke="#15803D"
              strokeWidth="1.8"
            />

            {/* Library Setup or Hold keep-out box */}
            {isSetup ? (
              <rect
                x={toTimeX(path.dataRequiredNs)}
                y={124}
                width={Math.max(4, toTimeX(captureEdge) - toTimeX(path.dataRequiredNs))}
                height={30}
                fill="#FDE68A"
                stroke="#B45309"
                strokeWidth="1"
                opacity="0.75"
              />
            ) : (
              <rect
                x={toTimeX(captureEdge)}
                y={124}
                width={Math.max(4, toTimeX(path.dataRequiredNs) - toTimeX(captureEdge))}
                height={30}
                fill="#FDE68A"
                stroke="#B45309"
                strokeWidth="1"
                opacity="0.75"
              />
            )}

            {/* Required Time Line */}
            <line
              x1={toTimeX(path.dataRequiredNs)}
              y1={72}
              x2={toTimeX(path.dataRequiredNs)}
              y2={162}
              stroke={met ? '#15803D' : '#DC2626'}
              strokeWidth="1.6"
              strokeDasharray="4 2"
            />

            {/* Slack Bridge Callout */}
            {(() => {
              const xA = toTimeX(path.dataArrivalNs);
              const xR = toTimeX(path.dataRequiredNs);
              const leftX = Math.min(xA, xR);
              const rightX = Math.max(xA, xR);
              const midX = (leftX + rightX) * 0.5;
              const col = met ? '#15803D' : '#DC2626';
              return (
                <g>
                  <rect
                    x={leftX}
                    y={109}
                    width={Math.max(2, rightX - leftX)}
                    height={11}
                    fill={met ? '#BBF7D0' : '#FECACA'}
                    opacity="0.85"
                  />
                  <line x1={leftX} y1={114.5} x2={rightX} y2={114.5} stroke={col} strokeWidth="1.5" />
                  <text
                    x={Math.min(wfRight - 46, Math.max(wfLeft + 46, midX))}
                    y={118}
                    textAnchor="middle"
                    fill={col}
                    fontSize="9.5"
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
