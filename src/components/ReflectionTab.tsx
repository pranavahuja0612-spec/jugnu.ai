import { List, Trees, type LucideIcon } from 'lucide-react';
import { useMemo } from 'react';
import type { ReflectionView, Workspace } from '../hooks/useWorkspace';
import { INSIGHT_KINDS } from '../types';
import { KIND_LABEL, countLabel } from '../utils/labels';
import { InsightCard } from './InsightCard';
import { NightGarden } from './NightGarden';
import { Button, SourceTag, TabHeading } from './ui';

const VIEWS: { id: ReflectionView; label: string; icon: LucideIcon }[] = [
  { id: 'garden', label: '3D Night Garden', icon: Trees },
  { id: 'list', label: 'Evidence List', icon: List },
];

/** Every insight at once, grouped by kind. */
function EvidenceGroups({ workspace }: { workspace: Workspace }) {
  const { insights, entries, privacy, actions } = workspace;
  const privateIds = useMemo(() => new Set(entries.filter((entry) => entry.isPrivate).map((entry) => entry.id)), [entries]);
  const shareableIds = useMemo(() => new Set(privacy.shareableInsights.map((insight) => insight.id)), [privacy]);
  return INSIGHT_KINDS.map((kind) => {
    const group = insights.filter((insight) => insight.kind === kind);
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
              onShareNote={actions.toggleNoteShare}
            />
          ))}
        </div>
      </section>
    );
  });
}

export function ReflectionTab({ workspace }: { workspace: Workspace }) {
  const { reflection, insights, entries, reflectionStale, reflectionView, actions } = workspace;
  if (!reflection) return null;

  return (
    <div className="space-y-10">
      <TabHeading
        title="What your year shows"
        lead={`${countLabel(insights.length, 'insight')} from ${countLabel(entries.length, 'entry', 'entries')}. Every quote is your own words.`}
      />
      <SourceTag provenance={reflection.provenance} onRetry={actions.reflect} />
      {reflectionStale && (
        <div className="flex flex-wrap items-center gap-4 border-2 border-amber bg-surface p-5 text-lg">
          <p>Your entries changed. Reflecting again replaces these insights, any you reshaped, and the dares you committed to.</p>
          <Button variant="primary" onClick={actions.reflect}>
            Reflect again
          </Button>
        </div>
      )}

      <div role="group" aria-label="How to view your reflection" className="flex flex-wrap gap-3">
        {VIEWS.map(({ id, label, icon: Icon }) => (
          <Button
            key={id}
            aria-pressed={reflectionView === id}
            className={reflectionView === id ? 'border-amber text-amber' : ''}
            onClick={() => actions.setReflectionView(id)}
          >
            <Icon aria-hidden size={22} /> {label}
          </Button>
        ))}
      </div>

      {reflectionView === 'garden' && <NightGarden workspace={workspace} />}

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

      {insights.length === 0 && (
        <p className="border-2 border-line bg-surface p-6 text-xl">
          There isn’t enough here for an honest insight yet. Add a few more notes and reflect again.
        </p>
      )}
      {reflectionView === 'list' && <EvidenceGroups workspace={workspace} />}
      <div className="flex flex-wrap gap-4">
        <Button variant="primary" onClick={() => void actions.openTab('ask')}>
          Ask about your year
        </Button>
        <Button onClick={() => void actions.openTab('plan')}>Make a plan</Button>
      </div>
    </div>
  );
}
