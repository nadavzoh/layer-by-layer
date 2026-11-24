import { Fragment, useMemo, type ReactNode } from 'react';
import katex from 'katex';

/*
 * Consistent inline formatting primitives for chip identifiers and equations:
 * - <Code> for net names, pins, standard cells, macros, layers, files, and EDA commands
 * - <MathFormula> for inline mathematical expressions typeset with KaTeX
 * - <Equation> for standalone display-mode equations in a drafting-sheet frame
 */

export function Code({
  children,
  dark = false,
  className = '',
}: {
  children: ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <code className={`ds-code ${dark ? 'ds-code-dark' : ''} ${className}`.trim()}>
      {children}
    </code>
  );
}

/** Renders a list of technical identifiers as separate inline <Code> chips. */
export function CodeList({
  items,
  conjunction,
}: {
  items: string[];
  conjunction?: 'and' | 'or';
}) {
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={`${item}-${i}`}>
          {i > 0 && (
            conjunction && i === items.length - 1
              ? items.length > 2
                ? `, ${conjunction} `
                : ` ${conjunction} `
              : ', '
          )}
          <Code>{item}</Code>
        </Fragment>
      ))}
    </>
  );
}

export function MathFormula({
  tex,
  className = '',
}: {
  tex: string;
  className?: string;
}) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: false,
        throwOnError: false,
        strict: 'ignore',
      }),
    [tex],
  );
  return (
    <span
      className={`ds-math-inline ${className}`.trim()}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function Equation({
  tex,
  label,
  note,
  className = '',
}: {
  tex: string;
  label?: string;
  note?: ReactNode;
  className?: string;
}) {
  const html = useMemo(
    () =>
      katex.renderToString(tex, {
        displayMode: true,
        throwOnError: false,
        strict: 'ignore',
      }),
    [tex],
  );
  return (
    <figure className={`ds-equation ${className}`.trim()}>
      {label && <figcaption className="ds-equation-label">{label}</figcaption>}
      <div className="ds-equation-body" dangerouslySetInnerHTML={{ __html: html }} />
      {note && <div className="ds-equation-note">{note}</div>}
    </figure>
  );
}
