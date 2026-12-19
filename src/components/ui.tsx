import { RotateCw } from 'lucide-react';
import { createContext, useContext, useEffect, useRef, type ButtonHTMLAttributes } from 'react';
import type { Confidence, Evidence, Provenance } from '../types';
import { formatDate } from '../utils/dates';
import { FALLBACK_MESSAGE } from '../utils/labels';
import { JugnuMascot } from './JugnuMascot';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  size?: 'normal' | 'small';
}

export function Button({ variant = 'secondary', size = 'normal', className = '', type = 'button', ...props }: ButtonProps) {
  const look =
    variant === 'primary'
      ? 'border-amber bg-amber text-night hover:bg-cream hover:border-cream'
      : 'border-line bg-surface text-cream hover:border-cream';
  const space = size === 'small' ? 'px-4 py-2 text-base' : 'px-6 py-3 text-lg';
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 border-2 font-bold transition-colors disabled:cursor-not-allowed disabled:border-line disabled:bg-raised disabled:text-muted ${look} ${space} ${className}`}
      {...props}
    />
  );
}

/** False until the user first leaves the opening step. */
export const HasMovedContext = createContext(false);

/**
 * Takes focus only when the control that opened this step has gone from the page, so keyboard and
 * screen reader users are not sent back to the top. A step tab that was used keeps its focus.
 */
export function TabHeading({ title, lead }: { title: string; lead: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const hasMoved = useContext(HasMovedContext);
  useEffect(() => {
    if (hasMoved && document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, [hasMoved]);
  return (
    <div className="no-print max-w-3xl">
      <h2 ref={heading} tabIndex={-1} className="font-display text-4xl leading-tight font-extrabold outline-none sm:text-6xl">
        {title}
      </h2>
      <p className="mt-3 text-xl text-muted">{lead}</p>
    </div>
  );
}

/** Says where a result came from. Demo results are never passed off as live. */
export function SourceTag({ provenance, onRetry }: { provenance: Provenance; onRetry?: () => void }) {
  const { source, cached, reason, provider, model } = provenance;
  const label = source === 'demo' ? 'Demo result' : `Live ${provider}${cached ? ', saved copy' : ''}`;
  return (
    <p className="no-print flex flex-wrap items-center gap-3 text-base text-muted">
      <span className={`border-2 px-3 py-1 font-bold ${source === 'live' ? 'border-amber text-amber' : 'border-line text-cream'}`}>
        {label}
      </span>
      {model && <span>Free model: {model}</span>}
      {reason && (
        <span>
          {provider} {FALLBACK_MESSAGE[reason]}
        </span>
      )}
      {reason && reason !== 'waiting' && onRetry && (
        <Button size="small" onClick={onRetry}>
          <RotateCw aria-hidden size={18} /> Try live again
        </Button>
      )}
    </p>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: Confidence }) {
  if (confidence === 'strong') return <JugnuMascot state="bright" label="Strong evidence" />;
  if (confidence === 'thin') return <JugnuMascot state="dim" label="Thin evidence" />;
  return <span className="inline-flex min-h-11 items-center border-2 border-cream px-3 text-base font-bold">Moderate evidence</span>;
}

export function EvidenceList({ evidence, privateIds }: { evidence: Evidence[]; privateIds: Set<string> }) {
  return (
    <ul className="space-y-3">
      {evidence.map((item) => (
        <li key={item.entryId} className="bg-night p-4">
          <q className="font-serif text-lg leading-snug">{item.quote}</q>
          <p className="mt-2 text-base text-muted">
            {formatDate(item.date)}, entry {item.entryId}
            {privateIds.has(item.entryId) && <span className="font-bold text-private"> (private)</span>}
          </p>
        </li>
      ))}
    </ul>
  );
}
