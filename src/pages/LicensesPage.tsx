import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { ManifestData } from '../types/chip';

interface LicensesPageProps {
  manifest: ManifestData;
}

export function LicensesPage({ manifest }: LicensesPageProps) {
  return (
    <main className="mx-auto max-w-5xl px-5 pb-24 pt-10">
      <Link to="/" className="ds-btn ds-btn-compact no-underline">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        <span>Back to Course Map</span>
      </Link>

      <h1 className="mt-6 font-ds-display text-4xl font-extrabold tracking-tight text-ds-ink">
        Open-Source Licenses &amp; Data Provenance
      </h1>
      <p className="prose-measure mt-3 text-[16px] text-ds-ink-body">
        Layer by Layer uses strictly public open-source chip designs, open Process Design Kits (PDKs),
        open-source Electronic Design Automation (EDA) flows, and permissive frontend libraries. Every
        bundled dataset was generated offline using pinned Docker image{' '}
        <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold text-ds-ink">
          {manifest.orfsImage}
        </code>
        .
      </p>

      <section className="mt-10">
        <h2 className="font-ds-display text-2xl font-extrabold text-ds-ink">
          Bundled Chip Specimens &amp; PDK
        </h2>
        <div className="ds-sheet mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                <th className="px-5 py-3.5">Asset</th>
                <th className="px-4 py-3.5">Source</th>
                <th className="px-4 py-3.5">License</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              <tr>
                <td className="px-5 py-3.5 font-bold text-ds-ink">
                  SkyWater SKY130 PDK ({manifest.pdk})
                </td>
                <td className="px-4 py-3.5 text-ds-muted">Google / SkyWater Technology Foundry</td>
                <td className="px-4 py-3.5 font-ds-mono text-xs font-semibold text-ds-ink">Apache-2.0</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-bold text-ds-ink">
                  SKY130 transistor device models (sky130_fd_pr)
                </td>
                <td className="px-4 py-3.5 text-ds-muted">
                  Google / SkyWater Technology Foundry, simulated offline for the Transistors topic
                </td>
                <td className="px-4 py-3.5 font-ds-mono text-xs font-semibold text-ds-ink">Apache-2.0</td>
              </tr>
              <tr>
                <td className="px-5 py-3.5 font-bold text-ds-ink">
                  SKY130 high-density standard cell library (sky130_fd_sc_hd)
                </td>
                <td className="px-4 py-3.5 text-ds-muted">
                  Google / SkyWater Technology Foundry. Liberty, LEF, GDS, and CDL views as shipped with
                  OpenROAD-flow-scripts, excerpted and simulated offline for the Gates &amp; Standard Cells topic
                </td>
                <td className="px-4 py-3.5 font-ds-mono text-xs font-semibold text-ds-ink">Apache-2.0</td>
              </tr>
              {manifest.specimens.map((sp) => (
                <tr key={sp.id}>
                  <td className="px-5 py-3.5 font-bold text-ds-ink">
                    {sp.name} ({sp.tier})
                  </td>
                  <td className="px-4 py-3.5 font-ds-mono text-xs text-ds-muted">{sp.sourceLabel}</td>
                  <td className="px-4 py-3.5 font-ds-mono text-xs font-semibold text-ds-ink">{sp.license}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-ds-display text-2xl font-extrabold text-ds-ink">
          Offline Tooling &amp; Web Runtime Libraries
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="ds-sheet p-6">
            <h3 className="font-ds-display text-lg font-bold text-ds-ink">
              Offline EDA Pipeline (Not Bundled in Browser)
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-ds-ink-body">
              <li>
                <strong className="text-ds-ink">OpenROAD / OpenROAD-flow-scripts</strong> (OpenSTA,
                OpenRCX, PDNSim, TritonCTS, TritonRoute) - BSD-3-Clause
              </li>
              <li>
                <strong className="text-ds-ink">Yosys</strong> (synthesis &amp; formal LEC proofs) - ISC License
              </li>
              <li>
                <strong className="text-ds-ink">ngspice-36</strong> (offline RC, crosstalk, transistor, gate, and flip-flop SPICE sweeps) - Modified BSD License
              </li>
              <li>
                <strong className="text-ds-ink">Icarus Verilog 11.0</strong> (offline simulation of the unmodified RTL for the
                Specification &amp; RTL topic) - GPL-2.0-or-later (not linked into web bundle)
              </li>
              <li>
                <strong className="text-ds-ink">KLayout</strong> (offline GDS merge and cell layout extraction) - GPL-2.0+ (not
                linked into web bundle)
              </li>
              <li>
                <strong className="text-ds-ink">gdstk</strong> (offline Python GDS parser) - BSL-1.0
              </li>
              <li>
                <strong className="text-ds-ink">python-sat</strong> with the CaDiCaL solver (offline test pattern generation for
                the Design for Test topic) - MIT
              </li>
            </ul>
          </div>

          <div className="ds-sheet p-6">
            <h3 className="font-ds-display text-lg font-bold text-ds-ink">
              Bundled Frontend Packages &amp; Fonts
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-ds-ink-body">
              <li>
                <strong className="text-ds-ink">React, React Router, Three.js, Tailwind CSS</strong> - MIT
              </li>
              <li>
                <strong className="text-ds-ink">ELK.js</strong> - EPL-2.0
              </li>
              <li>
                <strong className="text-ds-ink">Lucide Icons</strong> - ISC
              </li>
              <li>
                <strong className="text-ds-ink">Tabler Icons</strong> (topic icons) - MIT
              </li>
              <li>
                <strong className="text-ds-ink">
                  Bricolage Grotesque, DM Sans, JetBrains Mono
                </strong>{' '}
                - SIL Open Font License 1.1 (OFL-1.1)
              </li>
            </ul>
          </div>
        </div>
      </section>
    </main>
  );
}
