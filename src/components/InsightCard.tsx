import { Check, Lock, LockOpen, MessageSquareWarning } from 'lucide-react';
import type { Insight } from '../types';
import { AREA_LABEL } from '../utils/labels';
import { JugnuMascot } from './JugnuMascot';
import { Button, ConfidenceBadge, EvidenceList } from './ui';

interface InsightCardProps {
  insight: Insight;
  isShareable: boolean;
  privateIds: Set<string>;
  onLock: (id: string) => void;
  onChallenge: (id: string) => void;
  onShareNote: (id: string) => void;
  /** Set only in the garden, where saying "this rings true" adds a firefly. */
  confirm?: { isConfirmed: boolean; onToggle: (id: string) => void };
}

/** One insight with its quotes. The garden and the list show the same card in slightly different words. */
export function InsightCard({ insight, isShareable, privateIds, onLock, onChallenge, onShareNote, confirm }: InsightCardProps) {
  const { id, title, finding, lifeArea, confidence, evidence, isPrivate, userNote, isNoteShared = false } = insight;
  const lockText = confirm ? 'Lock in Secret Jar' : 'Mark private';
  const challengeText = confirm ? 'Challenge / Reshape' : 'Challenge this';
  return (
    <article
      id={`insight-${id}`}
      aria-labelledby={`${id}-title`}
      className={`flex scroll-mt-6 flex-col gap-5 border-2 bg-surface p-6 ${isPrivate ? 'border-private' : 'border-line'}`}
    >
      <div className="flex flex-wrap gap-3">
        <ConfidenceBadge confidence={confidence} />
        {userNote && <JugnuMascot state="tilt" label="Reshaped by you" />}
        {isPrivate && <JugnuMascot state="private" label="Private" />}
      </div>
      <div>
        <h4 id={`${id}-title`} className="font-display text-2xl leading-tight font-bold sm:text-3xl">
          {title}
        </h4>
        <p className="mt-3 text-lg">{finding}</p>
        {userNote && <p className="mt-3 text-lg text-coral">Your note: {userNote}</p>}
        <p className="mt-3 text-base text-muted">Life area: {AREA_LABEL[lifeArea]}</p>
      </div>
      <EvidenceList evidence={evidence} privateIds={privateIds} />
      {userNote && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-lg font-bold">
          <input
            type="checkbox"
            className="size-6 accent-amber"
            checked={isNoteShared}
            aria-label={`OK to share: ${title}`}
            onChange={() => onShareNote(id)}
          />
          OK to share
          <span className="font-normal text-muted">{isNoteShared ? 'Can appear in the Story.' : 'Kept out of the Story.'}</span>
        </label>
      )}
      {!isPrivate && !isShareable && (!userNote || isNoteShared) && (
        <p className="text-base font-bold text-private">Stays out of the Story, because it draws on something private.</p>
      )}
      <div className="mt-auto flex flex-wrap gap-3">
        {confirm && (
          <Button
            size="small"
            aria-pressed={confirm.isConfirmed}
            aria-label={`Rings true: ${title}`}
            className={confirm.isConfirmed ? 'border-amber text-amber' : ''}
            onClick={() => confirm.onToggle(id)}
          >
            <Check aria-hidden size={18} /> Rings true
          </Button>
        )}
        <Button
          size="small"
          aria-pressed={isPrivate}
          aria-label={`${isPrivate ? 'Unlock' : lockText}: ${title}`}
          onClick={() => onLock(id)}
        >
          {isPrivate ? <Lock aria-hidden size={18} /> : <LockOpen aria-hidden size={18} />}
          {isPrivate ? 'Private' : lockText}
        </Button>
        <Button size="small" aria-label={`${challengeText}: ${title}`} onClick={() => onChallenge(id)}>
          <MessageSquareWarning aria-hidden size={18} /> {challengeText}
        </Button>
      </div>
    </article>
  );
}
