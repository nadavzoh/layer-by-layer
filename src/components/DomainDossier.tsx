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
      className="ds-sheet my-8 overflow-hidden"
    >
      <dl className="divide-y-[1.5px] divide-ds-line">
        <div className="grid grid-cols-1 gap-1.5 px-5 py-4 md:grid-cols-[210px_1fr] md:gap-6">
          <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">
            Question it answers
          </dt>
          <dd className="text-[15px] font-semibold leading-relaxed text-ds-ink">{question}</dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-4 md:grid-cols-[210px_1fr] md:gap-6">
          <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">
            Where it sits in the flow
          </dt>
          <dd className="text-[14.5px] leading-relaxed text-ds-ink-body">{flowPosition}</dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-4 md:grid-cols-[210px_1fr] md:gap-6">
          <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">
            Inputs, outputs &amp; formats
          </dt>
          <dd className="grid grid-cols-1 gap-3 text-[13.5px] sm:grid-cols-2">
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
              <span className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                Inputs
              </span>
              <ul className="mt-2 space-y-1 text-ds-ink">
                {inputsOutputs.inputs.map((inp) => (
                  <li key={inp} className="font-ds-mono text-xs font-medium">
                    {inp}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
              <span className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                Outputs
              </span>
              <ul className="mt-2 space-y-1 text-ds-ink">
                {inputsOutputs.outputs.map((out) => (
                  <li key={out} className="font-ds-mono text-xs font-medium">
                    {out}
                  </li>
                ))}
              </ul>
            </div>
          </dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-4 md:grid-cols-[210px_1fr] md:gap-6">
          <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">
            Tooling landscape
          </dt>
          <dd className="text-[14.5px] leading-relaxed text-ds-ink-body">
            <span className="font-semibold text-ds-ink">{tools.category}</span>
            <span>
              {' '}
              - Open-source:{' '}
              <span className="rounded-[6px] border border-ds-line bg-ds-draft px-2 py-0.5 font-ds-mono text-xs font-semibold text-ds-ink">
                {tools.openSource}
              </span>
              . Well-known commercial tools: {tools.commercialExamples}.
            </span>
          </dd>
        </div>

        <div className="grid grid-cols-1 gap-1.5 px-5 py-4 md:grid-cols-[210px_1fr] md:gap-6">
          <dt className="font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted">
            What real results look like
          </dt>
          <dd className="text-[14.5px] leading-relaxed text-ds-ink-body">{realResults}</dd>
        </div>
      </dl>
    </aside>
  );
}
