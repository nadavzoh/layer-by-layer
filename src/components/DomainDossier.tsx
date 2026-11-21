interface DomainDossierProps {
  question: string;
  flowPosition: string;
  inputsOutputs: { inputs: string[]; outputs: string[] };
  tools: { category: string; openSource: string; commercialExamples: string };
  realResults: string;
}

export function DomainDossier({
  question,
  flowPosition,
  inputsOutputs,
  tools,
  realResults,
}: DomainDossierProps) {
  return (
    <aside
      aria-label="Domain specification summary"
      className="my-8 border-y border-[#DAD6CC] bg-[#FFFFFF]"
    >
      <dl className="divide-y divide-[#EBE8E1]">
        <div className="grid grid-cols-1 gap-1.5 px-5 py-3.5 md:grid-cols-[200px_1fr] md:gap-6">
          <dt className="text-[12.5px] font-semibold text-[#525866]">Question it answers</dt>
          <dd className="text-[14.5px] font-medium leading-relaxed text-[#17191C]">{question}</dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-3.5 md:grid-cols-[200px_1fr] md:gap-6">
          <dt className="text-[12.5px] font-semibold text-[#525866]">Where it sits in the flow</dt>
          <dd className="text-[14px] leading-relaxed text-[#17191C]">{flowPosition}</dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-3.5 md:grid-cols-[200px_1fr] md:gap-6">
          <dt className="text-[12.5px] font-semibold text-[#525866]">Inputs, outputs & formats</dt>
          <dd className="grid grid-cols-1 gap-3 text-[13.5px] sm:grid-cols-2">
            <div>
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#757C8A]">
                Inputs
              </span>
              <ul className="mt-1 space-y-0.5 text-[#17191C]">
                {inputsOutputs.inputs.map((inp) => (
                  <li key={inp} className="font-mono text-[12.5px]">
                    {inp}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-[#757C8A]">
                Outputs
              </span>
              <ul className="mt-1 space-y-0.5 text-[#17191C]">
                {inputsOutputs.outputs.map((out) => (
                  <li key={out} className="font-mono text-[12.5px]">
                    {out}
                  </li>
                ))}
              </ul>
            </div>
          </dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-3.5 md:grid-cols-[200px_1fr] md:gap-6">
          <dt className="text-[12.5px] font-semibold text-[#525866]">Tooling landscape</dt>
          <dd className="text-[14px] leading-relaxed text-[#17191C]">
            <span className="font-medium">{tools.category}</span>
            <span className="text-[#525866]">
              {' '}
              - Open-source: <span className="font-mono text-[13px] text-[#17191C]">{tools.openSource}</span>.
              Well-known commercial tools: {tools.commercialExamples}.
            </span>
          </dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-3.5 md:grid-cols-[200px_1fr] md:gap-6">
          <dt className="text-[12.5px] font-semibold text-[#525866]">What real results look like</dt>
          <dd className="text-[14px] leading-relaxed text-[#525866]">{realResults}</dd>
        </div>
      </dl>
    </aside>
  );
}
