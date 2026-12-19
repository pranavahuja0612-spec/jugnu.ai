import { X } from 'lucide-react';
import { useEffect } from 'react';
import { GUIDE_TITLE_ID } from '../hooks/useGuide';
import type { SampleId } from '../utils/labels';
import { Button } from './ui';

const STEPS = [
  { title: 'Bring your year', text: 'Add notes or files, or try a sample.' },
  { title: 'Question what I found', text: 'See the proof, and tell me when I’m wrong.' },
  { title: 'Keep secrets secret', text: 'What you lock stays out of your Story.' },
];

interface GuideProps {
  onSample: (id: SampleId) => void;
  onOwnNotes: () => void;
  onHide: () => void;
}

/** Part of the page, not a pop-up, so nothing is covered and nothing traps focus. */
export function Guide({ onSample, onOwnNotes, onHide }: GuideProps) {
  useEffect(() => {
    const hideOnEscape = (event: KeyboardEvent) => {
      // An open dialog uses Escape to close itself.
      if (event.key === 'Escape' && !event.isComposing && !document.querySelector('dialog[open]')) onHide();
    };
    document.addEventListener('keydown', hideOnEscape);
    return () => document.removeEventListener('keydown', hideOnEscape);
  }, [onHide]);

  return (
    <section aria-labelledby={GUIDE_TITLE_ID} className="flex flex-col gap-6 border-2 border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={GUIDE_TITLE_ID} tabIndex={-1} className="font-display text-3xl font-extrabold outline-none">
          How Jugnu works
        </h3>
        <Button size="small" onClick={onHide}>
          <X aria-hidden size={18} /> Hide guide
        </Button>
      </div>
      <ol className="space-y-4">
        {STEPS.map(({ title, text }, index) => (
          <li key={title} className="flex items-start gap-4">
            <span aria-hidden className="flex size-11 shrink-0 items-center justify-center bg-amber font-display text-2xl font-extrabold text-night">
              {index + 1}
            </span>
            <p className="text-lg leading-snug text-muted">
              <strong className="block text-xl text-cream">{title}</strong> {text}
            </p>
          </li>
        ))}
      </ol>
      <div className="flex flex-col gap-3">
        <Button variant="primary" aria-describedby="sample-rich" onClick={() => onSample('rich')}>
          Try Rich Year
        </Button>
        <p id="sample-rich" className="text-base text-muted">
          A solo founder’s messy year, with two sensitive entries already locked.
        </p>
        <Button aria-describedby="sample-thin" onClick={() => onSample('thin')}>
          Try Thin Evidence
        </Button>
        <p id="sample-thin" className="text-base text-muted">
          A four-entry team log, to see Jugnu admit what it can’t know.
        </p>
        <Button onClick={onOwnNotes}>Add my own notes</Button>
      </div>
    </section>
  );
}
