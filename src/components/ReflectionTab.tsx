import { Lock, LockOpen, MessageSquareWarning } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Workspace } from '../hooks/useWorkspace';
import { INSIGHT_KINDS, type Insight, type LifeArea } from '../types';
import { AREA_LABEL, KIND_LABEL, countLabel } from '../utils/labels';
import { JugnuMascot } from './JugnuMascot';
import { NightGarden } from './NightGarden';
import { Button, ConfidenceBadge, EvidenceList, SourceTag, TabHeading } from './ui';

interface InsightCardProps {
  insight: Insight;
  isShareable: boolean;
  privateIds: Set<string>;
  onLock: (id: string) => void;
  onChallenge: (id: string) => void;
}

function InsightCard({ insight, isShareable, privateIds, onLock, onChallenge }: InsightCardProps) {
  const { id, title, finding, lifeArea, confidence, evidence, isPrivate, userNote } = insight;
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
      {!isPrivate && !isShareable && (
        <p className="text-base font-bold text-private">Stays out of the Story, because it draws on something private.</p>
      )}
      <div className="mt-auto flex flex-wrap gap-3">
        <Button
          size="small"
          aria-pressed={isPrivate}
          aria-label={`${isPrivate ? 'Unlock' : 'Mark private'}: ${title}`}
          onClick={() => onLock(id)}
        >
          {isPrivate ? <Lock aria-hidden size={18} /> : <LockOpen aria-hidden size={18} />}
          {isPrivate ? 'Private' : 'Mark private'}
        </Button>
        <Button size="small" aria-label={`Challenge this: ${title}`} onClick={() => onChallenge(id)}>
          <MessageSquareWarning aria-hidden size={18} /> Challenge this
        </Button>
      </div>
    </article>
  );
}

export function ReflectionTab({ workspace }: { workspace: Workspace }) {
  const { reflection, insights, entries, privacy, reflectionStale, actions } = workspace;
  const [selectedArea, setSelectedArea] = useState<LifeArea | null>(null);
  const privateIds = useMemo(() => new Set(entries.filter((entry) => entry.isPrivate).map((entry) => entry.id)), [entries]);
  const shareableIds = useMemo(() => new Set(privacy.shareableInsights.map((insight) => insight.id)), [privacy]);
  const visibleInsights = useMemo(
    () => (selectedArea ? insights.filter((insight) => insight.lifeArea === selectedArea) : insights),
    [insights, selectedArea],
  );
  if (!reflection) return null;

  return (
    <div className="space-y-10">
      <TabHeading
        title="What your year shows"
        lead={`${countLabel(insights.length, 'insight')} from ${countLabel(entries.length, 'entry', 'entries')}. Every quote is your own words.`}
      />
      <SourceTag provenance={reflection.provenance} onRetry={actions.reflect} />
      {reflectionStale && (
        <div className="flex flex-wrap items-center gap-4 border-2 border-amber p-5 text-lg">
          <p>Your entries changed. Reflecting again replaces these insights and any you reshaped.</p>
          <Button variant="primary" onClick={actions.reflect}>
            Reflect again
          </Button>
        </div>
      )}

      <NightGarden entries={entries} insights={insights} selected={selectedArea} onSelect={setSelectedArea} />

      <section aria-labelledby="admission-title" className="border-2 border-cream bg-cream p-6 text-night sm:p-8">
        <h3 id="admission-title" className="font-display text-3xl font-extrabold sm:text-4xl">
          Plain admission: where evidence is thin
        </h3>
        <p className="mt-2 text-lg">Your entries can’t tell us:</p>
        <ul className="mt-5 grid gap-x-10 gap-y-5 lg:grid-cols-2">
          {reflection.value.admissions.map((admission) => (
            <li key={admission.gap} className="border-t-2 border-night pt-3 text-lg">
              <p className="font-bold">{admission.gap}</p>
              <p>What would help: {admission.wouldHelp}</p>
            </li>
          ))}
        </ul>
      </section>

      {selectedArea && visibleInsights.length === 0 && (
        <p className="border-2 border-line p-6 text-xl">
          No insight is mainly about {AREA_LABEL[selectedArea].toLowerCase()}. Anything you wrote about it is listed in the garden above.
        </p>
      )}
      {!selectedArea && insights.length === 0 && (
        <p className="border-2 border-line p-6 text-xl">
          There isn’t enough here for an honest insight yet. Add a few more notes and reflect again.
        </p>
      )}
      {INSIGHT_KINDS.map((kind) => {
        const group = visibleInsights.filter((insight) => insight.kind === kind);
        if (group.length === 0) return null;
        return (
          <section key={kind} aria-labelledby={`${kind}-title`}>
            <h3 id={`${kind}-title`} className="font-display text-3xl font-extrabold sm:text-4xl">
              {KIND_LABEL[kind].title}
            </h3>
            <p className="mt-1 text-lg text-muted">{KIND_LABEL[kind].hint}</p>
            <div className="mt-5 grid gap-6 lg:grid-cols-2">
              {group.map((insight) => (
                <InsightCard
                  key={insight.id}
                  insight={insight}
                  isShareable={shareableIds.has(insight.id)}
                  privateIds={privateIds}
                  onLock={actions.toggleInsight}
                  onChallenge={actions.challenge}
                />
              ))}
            </div>
          </section>
        );
      })}
      <div className="flex flex-wrap gap-4">
        <Button variant="primary" onClick={() => void actions.openTab('ask')}>
          Ask about your year
        </Button>
        <Button onClick={() => void actions.openTab('plan')}>Make a plan</Button>
      </div>
    </div>
  );
}
