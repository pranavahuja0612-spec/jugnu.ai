import { memo, useMemo, useState } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { LIFE_AREAS } from '../types';
import type { Entry, LifeArea } from '../types';
import { formatDate } from '../utils/dates';
import { AREA_LABEL, countLabel } from '../utils/labels';
import { looksSensitive } from '../utils/lexicon';
import { JugnuMascot } from './JugnuMascot';
import { Button } from './ui';

type Filter = 'all' | 'locked' | LifeArea;

const FOCUS_RING = 'focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-amber';

interface EntryRowProps {
  entry: Entry;
  onToggle: (id: string) => void;
}

const EntryRow = memo(function EntryRow({ entry, onToggle }: EntryRowProps) {
  const { id, date, text, lifeArea, isPrivate } = entry;
  const LockIcon = isPrivate ? Lock : LockOpen;
  const lockText = isPrivate ? 'Private' : 'Mark private';

  return (
    <li className="flex flex-col gap-4 border-b-2 border-line p-5 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-lg text-muted">
          <span className="font-bold text-amber">{id}</span>
          <span>{formatDate(date)}</span>
          <span>{AREA_LABEL[lifeArea]}</span>
        </p>
        <p className="mt-2 text-xl leading-relaxed break-words whitespace-pre-wrap text-cream">{text}</p>
        {!isPrivate && looksSensitive(text) && <p className="mt-2 text-base font-bold text-coral">Looks sensitive</p>}
      </div>
      <button
        type="button"
        aria-pressed={isPrivate}
        aria-label={`${lockText}, entry ${id}`}
        onClick={() => onToggle(id)}
        className={`inline-flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 border-2 px-4 py-2 text-lg font-bold ${FOCUS_RING} ${
          isPrivate ? 'border-private text-private' : 'border-line text-cream hover:border-cream'
        }`}
      >
        <LockIcon aria-hidden="true" size={20} />
        {lockText}
      </button>
    </li>
  );
});

interface EntryListProps {
  entries: Entry[];
  onToggle: (id: string) => void;
  onToggleArea: (area: LifeArea, isPrivate: boolean) => void;
}

export function EntryList({ entries, onToggle, onToggleArea }: EntryListProps) {
  const [search, setSearch] = useState('');
  const [chosenFilter, setChosenFilter] = useState<Filter>('all');

  const presentAreas = useMemo(
    () => LIFE_AREAS.filter((area) => entries.some((entry) => entry.lifeArea === area)),
    [entries],
  );
  const lockedCount = useMemo(() => entries.filter((entry) => entry.isPrivate).length, [entries]);

  const selectedArea = presentAreas.find((area) => area === chosenFilter) ?? null;
  // An area can vanish when the entries are replaced, so fall back to showing everything.
  const filter: Filter = chosenFilter === 'locked' ? 'locked' : (selectedArea ?? 'all');

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      const inFilter = filter === 'all' || (filter === 'locked' ? entry.isPrivate : entry.lifeArea === filter);
      const searchable = `${entry.id} ${formatDate(entry.date)} ${entry.text}`.toLowerCase();
      return inFilter && searchable.includes(query);
    });
  }, [entries, filter, search]);

  const areaFullyLocked =
    selectedArea !== null && entries.every((entry) => entry.lifeArea !== selectedArea || entry.isPrivate);

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'locked', label: 'Locked' },
    ...presentAreas.map((area) => ({ value: area, label: AREA_LABEL[area] })),
  ];

  return (
    <section aria-labelledby="entry-list-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <h2 id="entry-list-heading" className="font-display text-3xl font-bold text-cream sm:text-4xl">
          {countLabel(entries.length, 'entry', 'entries')}, {lockedCount} locked
        </h2>
        <JugnuMascot state="private" label="Secret Jar" />
        <p className="max-w-3xl text-lg leading-relaxed text-muted">
          Locked entries go in your Secret Jar. Jugnu still reads them for your private reflection, but they never reach
          the Story.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="entry-search" className="text-lg font-bold text-cream">
          Search your entries
        </label>
        <input
          id="entry-search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className={`min-h-12 w-full max-w-xl border-2 border-line bg-surface px-4 py-2 text-lg text-cream ${FOCUS_RING}`}
        />
      </div>

      <div role="group" aria-label="Filter entries" className="flex flex-wrap gap-3">
        {filters.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => setChosenFilter(value)}
            className={`min-h-12 cursor-pointer border-2 px-4 py-2 text-lg font-bold ${FOCUS_RING} ${
              filter === value ? 'border-amber bg-amber text-night' : 'border-line text-cream hover:border-cream'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {selectedArea && (
        <div>
          <Button variant="secondary" size="small" onClick={() => onToggleArea(selectedArea, !areaFullyLocked)}>
            {areaFullyLocked ? 'Unlock' : 'Lock'} all in {AREA_LABEL[selectedArea]}
          </Button>
        </div>
      )}

      <p aria-live="polite" className="sr-only">
        Showing {countLabel(visible.length, 'entry', 'entries')}
      </p>

      {visible.length > 0 ? (
        <div
          role="region"
          aria-label="Your entries"
          tabIndex={0}
          className={`max-h-[560px] overflow-y-auto border-2 border-line bg-surface ${FOCUS_RING}`}
        >
          <ul>
            {visible.map((entry) => (
              <EntryRow key={entry.id} entry={entry} onToggle={onToggle} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="border-2 border-line bg-surface p-6 text-lg text-muted">
          No entries match. Try another word or choose All.
        </p>
      )}
    </section>
  );
}
