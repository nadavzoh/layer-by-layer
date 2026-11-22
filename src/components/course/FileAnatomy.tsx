import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { FileExcerptSegment } from '../../types/chip';

/*
 * "The files": a real file excerpt, cut verbatim by the bake scripts, with each
 * part explained field by field. One of the three fixed elements of every topic.
 */

export interface AnatomyNote {
  title: string;
  body: ReactNode;
  /** Which tool or step reads this part */
  readBy?: string;
}

export interface AnatomyFile {
  id: string;
  /** Tab label */
  label: string;
  fileName: string;
  /** Size, line count, or role of the whole file */
  meta: string;
  segments: FileExcerptSegment[];
  /** Notes keyed by segment id. A segment id with a numeric suffix ("pin-input-2") shares the note of its base id. */
  notes: Record<string, AnatomyNote>;
}

function noteKey(id: string): string {
  return id.replace(/-\d+$/, '');
}

function OmittedRow({ segment }: { segment: FileExcerptSegment }) {
  const n = segment.omittedLines ?? 0;
  const text =
    n > 0
      ? `${n.toLocaleString('en-US')} ${n === 1 ? 'line' : 'lines'} not shown${segment.note ? ` (${segment.note})` : ''}`
      : (segment.note ?? '');
  if (!text) return null;
  return (
    <div className="flex items-center gap-3 px-4 py-1.5" aria-hidden={n === 0}>
      {/* The label stays at the left edge, so it is in view however wide the longest line makes the pane. */}
      <span className="h-0 w-[52px] shrink-0 border-t-[1.5px] border-dashed border-ds-line" />
      <span className="font-ds-sans text-xs font-semibold text-ds-muted">{text}</span>
      <span className="h-0 flex-1 border-t-[1.5px] border-dashed border-ds-line" />
    </div>
  );
}

export function FileAnatomy({ files, initialFileId }: { files: AnatomyFile[]; initialFileId?: string }) {
  const [fileId, setFileId] = useState(initialFileId ?? files[0].id);
  const file = files.find((f) => f.id === fileId) ?? files[0];
  const firstKey = (f: AnatomyFile) => {
    const seg = f.segments.find((s) => s.id !== 'omitted' && f.notes[noteKey(s.id)]);
    return seg ? noteKey(seg.id) : '';
  };
  const [selectedByFile, setSelectedByFile] = useState<Record<string, string>>({});
  const selected = selectedByFile[file.id] ?? firstKey(file);
  const note = file.notes[selected];
  const noteOrder = Array.from(
    new Set(file.segments.filter((s) => s.id !== 'omitted' && file.notes[noteKey(s.id)]).map((s) => noteKey(s.id))),
  );
  const position = noteOrder.indexOf(selected);
  const select = (key: string) => setSelectedByFile((prev) => ({ ...prev, [file.id]: key }));

  // Keep the selected part in view inside the excerpt pane, without moving the page itself.
  const paneRef = useRef<HTMLDivElement>(null);
  const shownFileRef = useRef(file.id);
  useEffect(() => {
    const pane = paneRef.current;
    if (!pane) return;
    const fileChanged = shownFileRef.current !== file.id;
    shownFileRef.current = file.id;
    if (fileChanged) pane.scrollLeft = 0;
    const active = pane.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!active) {
      if (fileChanged) pane.scrollTop = 0;
      return;
    }
    const paneBox = pane.getBoundingClientRect();
    const box = active.getBoundingClientRect();
    const top = box.top - paneBox.top + pane.scrollTop;
    const hidden = box.top < paneBox.top || box.bottom > paneBox.bottom;
    if (fileChanged || hidden) pane.scrollTop = Math.max(0, top - 48);
  }, [file.id, selected]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-4">
        <div className="ds-segmented" role="tablist" aria-label="File to read">
          {files.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={f.id === file.id}
              className="ds-segmented-item"
              onClick={() => setFileId(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <p className="min-w-0 text-[13.5px] leading-snug text-ds-muted">
          <span className="font-ds-mono text-xs font-bold text-ds-ink">{file.fileName}</span>
          <span className="mx-2" aria-hidden>
            /
          </span>
          {file.meta}
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line xl:border-b-0 xl:border-r-[1.5px]">
          <div ref={paneRef} className="max-h-[640px] overflow-auto py-3" tabIndex={0} role="group" aria-label={`Excerpt of ${file.fileName}`}>
            <div className="min-w-max">
              {file.segments.map((seg, i) => {
                if (seg.id === 'omitted') return <OmittedRow key={`o${i}`} segment={seg} />;
                const key = noteKey(seg.id);
                const hasNote = Boolean(file.notes[key]);
                const lines = (seg.text ?? '').split('\n');
                const active = hasNote && key === selected;
                const body = (
                  <span className="flex">
                    <span
                      className="w-[68px] shrink-0 select-none whitespace-pre pr-3 text-right text-ds-muted"
                      aria-hidden
                    >
                      {lines.map((_, li) => (seg.startLine ?? 1) + li).join('\n')}
                    </span>
                    <code className="block whitespace-pre text-ds-ink">{seg.text}</code>
                  </span>
                );
                const base = 'block w-full px-2 py-1 text-left font-ds-mono text-[12.5px] leading-[1.65]';
                return hasNote ? (
                  <button
                    key={seg.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => select(key)}
                    className={`${base} cursor-pointer transition-colors ${
                      active ? 'bg-ds-mint-tint outline-[1.5px] -outline-offset-[1.5px] outline-ds-mint-border' : 'hover:bg-ds-draft'
                    }`}
                  >
                    {body}
                  </button>
                ) : (
                  <div key={seg.id} className={base}>
                    {body}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-ds-draft p-5" aria-live="polite">
          {note ? (
            <div className="xl:sticky xl:top-24">
              <p className="font-ds-mono text-xs font-bold text-ds-muted">
                Part {position + 1} of {noteOrder.length}
              </p>
              <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{note.title}</h3>
              <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ds-ink-body">{note.body}</div>
              {note.readBy && (
                <p className="mt-4 rounded-[10px] border-[1.5px] border-ds-line bg-ds-sheet px-3.5 py-2.5 text-[13.5px] leading-snug text-ds-ink-body">
                  <span className="font-semibold text-ds-ink">Read by: </span>
                  {note.readBy}
                </p>
              )}
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  className="ds-btn ds-btn-compact"
                  disabled={position <= 0}
                  onClick={() => select(noteOrder[position - 1])}
                >
                  Previous part
                </button>
                <button
                  type="button"
                  className="ds-btn ds-btn-compact"
                  disabled={position >= noteOrder.length - 1}
                  onClick={() => select(noteOrder[position + 1])}
                >
                  Next part
                </button>
              </div>
            </div>
          ) : (
            <p className="text-[14.5px] text-ds-muted">Select a highlighted part of the file to read what it says.</p>
          )}
        </div>
      </div>
    </div>
  );
}
