import { memo } from 'react';
import type { Workspace } from '../hooks/useWorkspace';
import { ACTION_TYPES, type ActionType, type Dare, type GardenZone, type Insight, type PlanAction } from '../types';
import { dareKey } from '../utils/gardenState';
import { ACTION_LABEL, countLabel, LANDMARK_NAME, TIER_LABEL } from '../utils/labels';
import { DareCheckbox } from './DareCheckbox';
import { Button, SourceTag, TabHeading } from './ui';

const COLUMN_TONE: Record<ActionType, string> = {
  start: 'border-amber text-amber',
  stop: 'border-coral text-coral',
  protect: 'border-private text-private',
};

interface ActionCardProps {
  item: PlanAction;
  insight: Insight | undefined;
  dare: Dare | undefined;
  zone: GardenZone | undefined;
  isShareable: boolean;
  onOpenInsight: (insightId: string) => void;
  onToggleDare: (key: string) => void;
}

const ActionCard = memo(function ActionCard({ item, insight, dare, zone, isShareable, onOpenInsight, onToggleDare }: ActionCardProps) {
  return (
    <li className="space-y-4 border-2 border-line bg-surface p-6">
      <p className="font-display text-4xl font-bold text-amber">{item.quarter}</p>
      <h4 className="font-display text-2xl leading-snug font-bold text-cream">{item.action}</h4>
      <p className="text-lg text-cream">First step: {item.firstStep}</p>
      {insight && (
        <button
          type="button"
          onClick={() => onOpenInsight(insight.id)}
          className="min-h-11 cursor-pointer text-left text-lg text-amber underline decoration-2 underline-offset-4 hover:text-cream"
        >
          From: {insight.title}
        </button>
      )}
      {!isShareable && <p className="text-lg font-semibold text-private">Stays out of the Story</p>}
      {dare && zone && (
        <DareCheckbox
          dare={dare}
          label="I’ll practise this"
          hint={`${LANDMARK_NAME[zone.area]}: ${TIER_LABEL[zone.tier]}`}
          onToggle={onToggleDare}
        />
      )}
    </li>
  );
});

export function PlanTab({ workspace }: { workspace: Workspace }) {
  const { plan, insights, privacy, busy, dares, garden, actions } = workspace;
  if (!plan) return null;

  const insightsById = new Map(insights.map((insight) => [insight.id, insight]));
  const shareableIds = new Set(privacy.shareableInsights.map((insight) => insight.id));
  const daresByKey = new Map(dares.map((dare) => [dare.key, dare]));

  return (
    <div className="space-y-10">
      <div className="space-y-4">
        <TabHeading title="A plan you can keep" lead="Small dares, each tied to something your year showed you. Commit to one and its landmark blooms." />
        <SourceTag provenance={plan.provenance} />
      </div>

      <div className="grid items-start gap-10 lg:grid-cols-3 lg:gap-8">
        {ACTION_TYPES.map((type) => {
          const items = plan.value.filter((item) => item.type === type);
          return (
            <section key={type} aria-labelledby={`plan-${type}`} className="space-y-6">
              <div className={`flex items-baseline justify-between gap-4 border-b-2 pb-3 ${COLUMN_TONE[type]}`}>
                <h3 id={`plan-${type}`} className="font-display text-4xl font-bold">
                  {ACTION_LABEL[type]}
                </h3>
                <p className="text-lg text-cream">{countLabel(items.length, 'action')}</p>
              </div>
              {items.length > 0 ? (
                <ul className="space-y-6">
                  {items.map((item) => {
                    const dare = daresByKey.get(dareKey(item));
                    return (
                    <ActionCard
                      key={`${item.insightId}-${item.action}`}
                      item={item}
                      insight={insightsById.get(item.insightId)}
                      isShareable={shareableIds.has(item.insightId)}
                      onOpenInsight={actions.showInsight}
                      dare={dare}
                      zone={garden?.zones.find((zone) => zone.area === dare?.area)}
                      onToggleDare={actions.toggleDare}
                    />
                    );
                  })}
                </ul>
              ) : (
                <p className="text-lg text-muted">Your entries did not point to anything to {type}.</p>
              )}
            </section>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-4">
        <Button variant="secondary" disabled={busy.includes('plan')} onClick={() => actions.buildPlan()}>
          Make it again
        </Button>
        <Button
          onClick={() => {
            actions.setReflectionView('garden');
            void actions.openTab('reflection');
          }}
        >
          See it in the garden
        </Button>
        <Button variant="primary" onClick={() => actions.openTab('story')}>
          See the story
        </Button>
      </div>
    </div>
  );
}
