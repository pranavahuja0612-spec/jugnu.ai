import { useMemo, useState } from 'react';
import type { ChangeEvent, DragEvent, FormEvent } from 'react';
import { Upload } from 'lucide-react';
import type { Workspace } from '../hooks/useWorkspace';
import { countLabel, SAMPLE_NAMES } from '../utils/labels';
import { ACCEPTED_EXTENSIONS } from '../utils/parser';
import { EntryList } from './EntryList';
import { Button, TabHeading } from './ui';

const SAMPLES = [
  {
    id: 'rich',
    label: 'Try Rich Year',
    description: "A solo founder's messy year, with two sensitive entries already locked.",
  },
  {
    id: 'thin',
    label: 'Try Thin Evidence',
    description: "A four-entry team log, to see Jugnu admit what it can't know.",
  },
] as const;

export function YearTab({ workspace }: { workspace: Workspace }) {
  const { entries, sample, actions } = workspace;
  const [notes, setNotes] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const loaded = useMemo(() => {
    // Still the sample only if nothing has been added to it.
    const name = sample?.size === entries.length ? SAMPLE_NAMES[sample.id] : 'Your notes';
    const locked = entries.filter((entry) => entry.isPrivate).length;
    return `${name}: ${countLabel(entries.length, 'entry', 'entries')}, ${locked} locked in your Secret Jar`;
  }, [entries, sample]);

  const submitNotes = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (actions.addText(notes)) setNotes('');
  };

  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // Reset so the same file can be chosen again after an edit.
    event.target.value = '';
    if (files.length > 0) void actions.addFiles(files);
  };

  const dragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(true);
  };

  const dropFiles = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) void actions.addFiles(files);
  };

  return (
    <div className="flex flex-col gap-12">
      <TabHeading title="Bring your year" lead="Journal notes, calendar exports, expense sheets, project logs. Mess is fine." />

      {entries.length > 0 && (
        <section aria-label="Loaded now" className="flex flex-wrap items-center gap-4 border-2 border-amber bg-surface p-5">
          <p className="mr-auto text-xl font-bold">{loaded}</p>
          <Button variant="primary" onClick={() => void actions.openTab('reflection')}>
            Reflect on my year
          </Button>
          <Button onClick={actions.clearAll}>Clear all</Button>
        </section>
      )}

      <section aria-label="Sample years" className="grid gap-8 md:grid-cols-2">
        {SAMPLES.map(({ id, label, description }) => (
          <div key={id} className="flex flex-col items-start gap-3">
            <Button variant="secondary" aria-describedby={`sample-${id}`} onClick={() => void actions.openSample(id)}>
              {label}
            </Button>
            <p id={`sample-${id}`} className="text-lg leading-relaxed text-muted">
              {description}
            </p>
          </div>
        ))}
      </section>

      <section aria-label="Add your own notes" className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={submitNotes} className="flex flex-col items-start gap-4">
          <label htmlFor="year-notes" className="text-xl font-bold text-cream">
            Paste your notes
          </label>
          <textarea
            id="year-notes"
            rows={8}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="14 Mar 2026: Finally took a day off"
            className="w-full border-2 border-line bg-surface p-4 text-lg leading-relaxed text-cream placeholder:text-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber"
          />
          <Button type="submit" variant="secondary" disabled={notes.trim() === ''}>
            Add notes
          </Button>
        </form>

        <div className="flex flex-col gap-4">
          <p className="text-xl font-bold text-cream">Or add files</p>
          <label
            onDragOver={dragOver}
            onDragLeave={() => setIsDragging(false)}
            onDrop={dropFiles}
            className={`flex min-h-64 flex-1 cursor-pointer flex-col items-center justify-center gap-4 border-2 border-dashed p-8 text-center hover:border-cream focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-amber ${
              isDragging ? 'border-amber bg-raised' : 'border-line bg-surface'
            }`}
          >
            <Upload aria-hidden="true" size={36} className="text-amber" />
            <span className="text-xl font-bold text-cream">Drop files here or choose files</span>
            <span className="text-lg text-muted">{ACCEPTED_EXTENSIONS.join(', ')}. Up to 15 MB each.</span>
            <input
              type="file"
              multiple
              accept={ACCEPTED_EXTENSIONS.join(',')}
              onChange={chooseFiles}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {entries.length > 0 && (
        <>
          <EntryList entries={entries} onToggle={actions.toggleEntry} onToggleArea={actions.setAreaPrivate} />
          <div>
            <Button variant="primary" onClick={() => actions.openTab('reflection')}>
              Reflect on my year
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
