import type { Dare } from '../types';

interface DareCheckboxProps {
  dare: Dare;
  label: string;
  hint?: string;
  onToggle: (key: string) => void;
}

/** Committing to a dare makes its landmark bloom. It never changes what the past year shows. */
export function DareCheckbox({ dare, label, hint, onToggle }: DareCheckboxProps) {
  return (
    <label
      className={`flex min-h-12 cursor-pointer items-start gap-4 border-2 p-4 text-lg font-bold hover:border-cream ${
        dare.isCommitted ? 'border-amber bg-raised text-amber' : 'border-line bg-night text-cream'
      }`}
    >
      <input
        type="checkbox"
        checked={dare.isCommitted}
        onChange={() => onToggle(dare.key)}
        aria-label={`${label}: ${dare.action}`}
        className="mt-1 size-6 shrink-0 cursor-pointer accent-amber"
      />
      <span>
        {label}
        {hint && <span className="block text-base font-normal text-muted">{hint}</span>}
      </span>
    </label>
  );
}
