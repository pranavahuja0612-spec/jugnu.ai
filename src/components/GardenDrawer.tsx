import { CloudFog, Footprints, Sparkles } from 'lucide-react';
import { memo, useMemo } from 'react';
import type { Workspace } from '../hooks/useWorkspace';
import type { GardenView, GardenZone } from '../types';
import { formatDate } from '../utils/dates';
import { ACTION_LABEL, AREA_DETAIL, AREA_LABEL, countLabel, LANDMARK_NAME, TIER_LABEL } from '../utils/labels';
import { DareCheckbox } from './DareCheckbox';
import { InsightCard } from './InsightCard';
import { Button, ConfidenceBadge, EvidenceList } from './ui';

const MAX_LOOSE_ENTRIES = 3;
const MAX_JAR_ITEMS = 12;

/** Says exactly where the bloom comes from, so a dare is never mistaken for evidence. */
function bloomReason({ evidenceTier, tendedCount }: GardenZone): string {
  const past = `Your notes alone put this at ${TIER_LABEL[evidenceTier]}.`;
  return tendedCount === 0
    ? past
    : `${past} Your commitment to ${countLabel(tendedCount, 'dare')} lifts it. The evidence is unchanged.`;
}

interface PanelHeadingProps {
  title: string;
  lead: string;
  onClose: () => void;
}

function PanelHeading({ title, lead, onClose }: PanelHeadingProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-3xl">
        <h3 className="font-display text-3xl font-extrabold sm:text-4xl">{title}</h3>
        <p className="mt-1 text-lg text-muted">{lead}</p>
      </div>
      <Button size="small" onClick={onClose}>
        Show the whole garden
      </Button>
    </div>
  );
}

interface ZonePanelProps
  extends Pick<Workspace, 'entries' | 'insights' | 'dares' | 'planIsCurrent' | 'confirmed' | 'privacy' | 'actions'> {
  zone: GardenZone;
  view: GardenView;
  isDrafting: boolean;
}

/** Takes only the parts of the workspace it shows, so a change elsewhere does not draw it again. */
const ZonePanel = memo(function ZonePanel({
  zone, view, entries, insights, dares, planIsCurrent, isDrafting, confirmed, privacy, actions,
}: ZonePanelProps) {
  const { area } = zone;
  const zoneInsights = insights.filter((insight) => insight.lifeArea === area);
  const zoneDares = dares.filter((dare) => dare.area === area);
  const privateIds = useMemo(() => new Set(entries.filter((entry) => entry.isPrivate).map((entry) => entry.id)), [entries]);
  const shareableIds = new Set(privacy.shareableInsights.map((insight) => insight.id));
  const quotedIds = new Set(zoneInsights.flatMap((insight) => insight.evidence.map((item) => item.entryId)));
  const loose = entries.filter((entry) => entry.lifeArea === area && !quotedIds.has(entry.id));
  const blindSpot = zoneInsights.find((insight) => insight.kind === 'blind_spot');
  const isForecast = view === 'ahead';

  return (
    <>
      <PanelHeading
        title={LANDMARK_NAME[area]}
        lead={`${AREA_DETAIL[area]}. ${countLabel(zone.entryCount, 'entry', 'entries')}, ${countLabel(zone.insightCount, 'insight')}.`}
        onClose={() => actions.focusGarden(null)}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 border-2 border-line bg-night p-5">
          <p data-testid="zone-tier" className="font-display text-2xl font-bold text-amber">
            {isForecast
              ? `Forecast: ${zone.forecastMoodLabel}, ${TIER_LABEL[zone.forecastTier]}`
              : `${zone.moodLabel}, ${TIER_LABEL[zone.tier]}`}
          </p>
          <p className="text-lg">
            {isForecast ? 'Where this could go if you keep every dare here. It is a forecast, not a finding.' : bloomReason(zone)}
          </p>
          <ConfidenceBadge confidence={zone.confidence} />
          {zone.isFoggy && (
            <div className="space-y-3 border-t-2 border-line pt-4">
              <p className="flex items-start gap-3 text-lg font-bold">
                <CloudFog aria-hidden size={24} className="mt-0.5 shrink-0" />
                Misty:{' '}
                {zone.supportCount === 0
                  ? 'no entry mentions this yet.'
                  : `thin evidence from ${countLabel(zone.supportCount, 'entry', 'entries')}.`}
              </p>
              <Button variant="primary" onClick={() => actions.clearMist(area)}>
                <Sparkles aria-hidden size={20} /> Clear Mist with Jugnu
              </Button>
            </div>
          )}
          {blindSpot && (
            <p className="flex items-start gap-3 border-t-2 border-line pt-4 text-lg text-coral">
              <Footprints aria-hidden size={24} className="mt-0.5 shrink-0" />
              <span>Hidden path: {blindSpot.title}</span>
            </p>
          )}
          {zone.keepsakes.length > 0 && (
            <div className="border-t-2 border-line pt-4">
              <h4 className="text-lg font-bold">Keepsakes</h4>
              <ul className="mt-2 space-y-2">
                {zone.keepsakes.map((keepsake) => (
                  <li key={keepsake.entryId} className="text-lg">
                    <q className="font-serif">{keepsake.quote}</q>
                    <span className="block text-base text-muted">
                      {formatDate(keepsake.date)}, entry {keepsake.entryId}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-4 border-2 border-line bg-night p-5">
          <h4 className="font-display text-2xl font-bold">Year-Ahead Dares</h4>
          {zoneDares.map((dare) => (
            <DareCheckbox
              key={dare.key}
              dare={dare}
              label={dare.action}
              hint={`${ACTION_LABEL[dare.type]}, ${dare.quarter}. First step: ${dare.firstStep}`}
              onToggle={actions.toggleDare}
            />
          ))}
          {zoneDares.length === 0 && planIsCurrent && (
            <p className="text-lg text-muted">Your plan has no dare here. This landmark grows as you add notes about it.</p>
          )}
          {!planIsCurrent && (
            <>
              <p className="text-lg text-muted">Dares come from your plan. Draft it here without leaving the garden.</p>
              <Button disabled={isDrafting || insights.length === 0} onClick={() => void actions.buildPlan()}>
                {isDrafting ? 'Drafting…' : 'Draft my dares'}
              </Button>
            </>
          )}
        </div>
      </div>

      {zoneInsights.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          {zoneInsights.map((insight) => (
            <InsightCard
              key={insight.id}
              insight={insight}
              isShareable={shareableIds.has(insight.id)}
              privateIds={privateIds}
              onLock={actions.toggleInsight}
              onChallenge={actions.challenge}
              onShareNote={actions.toggleNoteShare}
              isConfirmed={confirmed.includes(insight.id)}
              onConfirm={actions.toggleConfirm}
            />
          ))}
        </div>
      )}
      {loose.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xl font-bold">Also filed under {AREA_LABEL[area]}</h4>
          <EvidenceList
            evidence={loose.slice(0, MAX_LOOSE_ENTRIES).map(({ id, date, text }) => ({ entryId: id, date, quote: text }))}
            privateIds={privateIds}
          />
          {loose.length > MAX_LOOSE_ENTRIES && (
            <p className="text-base text-muted">And {loose.length - MAX_LOOSE_ENTRIES} more in Your Year.</p>
          )}
        </div>
      )}
    </>
  );
});

/** Lists what is locked without repeating the private words on screen. */
const JarPanel = memo(function JarPanel({ entries, insights, actions }: Pick<Workspace, 'entries' | 'insights' | 'actions'>) {
  const locked = [
    ...entries
      .filter((entry) => entry.isPrivate)
      .map(({ id, date, lifeArea }) => ({
        id,
        name: `Entry ${id}`,
        detail: `${formatDate(date)}, ${AREA_LABEL[lifeArea]}`,
        unlock: () => actions.toggleEntry(id),
      })),
    ...insights
      .filter((insight) => insight.isPrivate)
      .map(({ id, lifeArea }) => ({
        id,
        name: 'One insight',
        detail: AREA_LABEL[lifeArea],
        unlock: () => actions.toggleInsight(id),
      })),
  ];
  return (
    <>
      <PanelHeading
        title="Secret Jar"
        lead="Locked items light the jar and never reach the Story. Their words stay hidden here. Jugnu still reads them for your private reflection."
        onClose={() => actions.focusGarden(null)}
      />
      {locked.length === 0 ? (
        <p className="text-lg">The jar is empty. Lock any insight or entry to keep it here.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {locked.slice(0, MAX_JAR_ITEMS).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-4 border-2 border-private bg-night p-4">
              <p className="text-lg font-bold text-private">
                {item.name}
                <span className="block text-base font-normal text-muted">{item.detail}</span>
              </p>
              <Button size="small" aria-label={`Unlock ${item.name}, ${item.detail}`} onClick={item.unlock}>
                Unlock
              </Button>
            </li>
          ))}
        </ul>
      )}
      {locked.length > MAX_JAR_ITEMS && (
        <p className="text-base text-muted">And {locked.length - MAX_JAR_ITEMS} more in Your Year.</p>
      )}
    </>
  );
});

/** Opens under the garden with everything about the chosen landmark. */
export function GardenDrawer({ view, workspace }: { view: GardenView; workspace: Workspace }) {
  const { garden, gardenFocus, entries, insights, dares, planIsCurrent, busy, confirmed, privacy, actions } = workspace;
  const zone = garden?.zones.find((item) => item.area === gardenFocus);
  if (!gardenFocus) {
    return (
      <p className="border-x-2 border-b-2 border-line bg-surface p-5 text-lg text-muted">
        Choose a landmark to see its quotes, its mist, and its dares.
      </p>
    );
  }
  return (
    <section aria-label="Landmark details" className="space-y-6 border-x-2 border-b-2 border-line bg-surface p-5 sm:p-6">
      {gardenFocus === 'jar' && <JarPanel entries={entries} insights={insights} actions={actions} />}
      {zone && (
        <ZonePanel
          zone={zone}
          view={view}
          entries={entries}
          insights={insights}
          dares={dares}
          planIsCurrent={planIsCurrent}
          isDrafting={busy.includes('plan')}
          confirmed={confirmed}
          privacy={privacy}
          actions={actions}
        />
      )}
    </section>
  );
}
