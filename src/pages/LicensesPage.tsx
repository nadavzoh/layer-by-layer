import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import type { ManifestData } from '../types/chip';

interface LicensesPageProps {
  manifest: ManifestData;
}

export function LicensesPage({ manifest }: LicensesPageProps) {
  return (
    <main className="mx-auto max-w-5xl px-4 pb-24 pt-12 sm:px-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
        <span>Back to Lifecycle Map</span>
      </Link>

      <h1 className="mt-6 font-serif text-4xl font-semibold tracking-tight text-[#17191C]">
        Open-Source Licenses & Data Provenance
      </h1>
      <p className="prose-measure mt-3 text-[16px] text-[#525866]">
        Layer by Layer uses strictly public open-source chip designs, open Process Design Kits (PDKs),
        open-source Electronic Design Automation (EDA) flows, and permissive frontend libraries. Every
        bundled dataset was generated offline using pinned Docker image{' '}
        <code className="font-mono text-sm text-[#17191C]">{manifest.orfsImage}</code>.
      </p>

      <section className="mt-10">
        <h2 className="font-serif text-2xl font-semibold text-[#17191C]">
          Bundled Chip Specimens & PDK
        </h2>
        <div className="mt-4 overflow-x-auto rounded-lg border border-[#DFDCD4] bg-white">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE7DF] bg-[#FAF9F6] font-mono text-[11px] uppercase tracking-wider text-[#525866]">
                <th className="px-4 py-3 font-medium">Asset</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium">License</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE7DF]">
              <tr>
                <td className="px-4 py-3 font-medium text-[#17191C]">
                  SkyWater SKY130 PDK ({manifest.pdk})
                </td>
                <td className="px-4 py-3 text-[#525866]">Google / SkyWater Technology Foundry</td>
                <td className="px-4 py-3 font-mono text-xs text-[#17191C]">Apache-2.0</td>
              </tr>
              {manifest.specimens.map((sp) => (
                <tr key={sp.id}>
                  <td className="px-4 py-3 font-medium text-[#17191C]">
                    {sp.name} ({sp.tier})
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#525866]">{sp.sourceLabel}</td>
                  <td className="px-4 py-3 font-mono text-xs text-[#17191C]">{sp.license}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="font-serif text-2xl font-semibold text-[#17191C]">
          Offline Tooling & Web Runtime Libraries
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-[#DFDCD4] bg-white p-5">
            <h3 className="font-serif text-lg font-semibold text-[#17191C]">
              Offline EDA Pipeline (Not Bundled in Browser)
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#525866]">
              <li>
                <strong className="text-[#17191C]">OpenROAD / OpenROAD-flow-scripts</strong> (OpenSTA,
                OpenRCX, PDNSim, TritonCTS, TritonRoute) - BSD-3-Clause
              </li>
              <li>
                <strong className="text-[#17191C]">Yosys</strong> (synthesis &amp; formal LEC proofs) - ISC License
              </li>
              <li>
                <strong className="text-[#17191C]">ngspice-36</strong> (offline RC &amp; crosstalk SPICE sweeps) - Modified BSD License
              </li>
              <li>
                <strong className="text-[#17191C]">KLayout</strong> (offline GDS merge) - GPL-2.0+ (not
                linked into web bundle)
              </li>
              <li>
                <strong className="text-[#17191C]">gdstk</strong> (offline Python GDS parser) - BSL-1.0
              </li>
            </ul>
          </div>

          <div className="rounded-lg border border-[#DFDCD4] bg-white p-5">
            <h3 className="font-serif text-lg font-semibold text-[#17191C]">
              Bundled Frontend Packages & Fonts
            </h3>
            <ul className="mt-3 space-y-2 text-sm text-[#525866]">
              <li>
                <strong className="text-[#17191C]">React, React Router, Three.js, Tailwind CSS</strong> - MIT
              </li>
              <li>
                <strong className="text-[#17191C]">ELK.js</strong> - EPL-2.0
              </li>
              <li>
                <strong className="text-[#17191C]">Lucide Icons</strong> - ISC
              </li>
              <li>
                <strong className="text-[#17191C]">
                  Source Serif 4, IBM Plex Sans, JetBrains Mono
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
