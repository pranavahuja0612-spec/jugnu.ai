import { memo, useDeferredValue, useMemo, useRef, useState } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { LIFE_AREAS } from '../types';
import type { Entry, LifeArea } from '../types';
import { formatDate } from '../utils/dates';
import { AREA_LABEL, countLabel } from '../utils/labels';
import { looksSensitive } from '../utils/lexicon';
import { JugnuMascot } from './JugnuMascot';
import { Button } from './ui';

/** Only one page of rows is in the DOM at a time, so thousands of entries stay quick. */
const PAGE_SIZE = 50;

type Filter = 'all' | 'locked' | LifeArea;

const formatCount = (count: number) => count.toLocaleString('en-IN');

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

interface PageButtonProps {
  label: 'Previous' | 'Next';
  isOff: boolean;
  onClick: () => void;
}

/** Uses aria-disabled, not disabled, so keyboard focus is not lost on reaching the first or last page. */
function PageButton({ label, isOff, onClick }: PageButtonProps) {
  return (
    <Button
      aria-label={`${label} ${PAGE_SIZE} entries`}
      aria-disabled={isOff}
      onClick={onClick}
      className="aria-disabled:cursor-not-allowed aria-disabled:border-line aria-disabled:bg-raised aria-disabled:text-muted"
    >
      {label}
    </Button>
  );
}

interface EntryListProps {
  entries: Entry[];
  onToggle: (id: string) => void;
  onToggleArea: (area: LifeArea, isPrivate: boolean) => void;
}

export function EntryList({ entries, onToggle, onToggleArea }: EntryListProps) {
  const [search, setSearch] = useState('');
  const [chosenFilter, setChosenFilter] = useState<Filter>('all');
  const [chosenPage, setChosenPage] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const scrollArea = useRef<HTMLDivElement>(null);

  const presentAreas = useMemo(
    () => LIFE_AREAS.filter((area) => entries.some((entry) => entry.lifeArea === area)),
    [entries],
  );
  const lockedCount = useMemo(() => entries.filter((entry) => entry.isPrivate).length, [entries]);

  const selectedArea = presentAreas.find((area) => area === chosenFilter) ?? null;
  // An area can vanish when the entries are replaced, so fall back to showing everything.
  const filter: Filter = chosenFilter === 'locked' ? 'locked' : (selectedArea ?? 'all');

  const visible = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase();
    return entries.filter((entry) => {
      const inFilter = filter === 'all' || (filter === 'locked' ? entry.isPrivate : entry.lifeArea === filter);
      const searchable = `${entry.id} ${formatDate(entry.date)} ${entry.text}`.toLowerCase();
      return inFilter && searchable.includes(query);
    });
  }, [entries, filter, deferredSearch]);

  const lastPage = Math.max(0, Math.ceil(visible.length / PAGE_SIZE) - 1);
  // Locking, filtering, or replacing entries can shorten the list, so stay on a page that exists.
  const page = Math.min(chosenPage, lastPage);
  const start = page * PAGE_SIZE;
  const rows = useMemo(() => visible.slice(start, start + PAGE_SIZE), [visible, start]);
  const hasPages = lastPage > 0;

  const goToPage = (next: number) => {
    if (next < 0 || next > lastPage) return;
    setChosenPage(next);
    if (scrollArea.current) scrollArea.current.scrollTop = 0;
  };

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
          onChange={(event) => {
            setSearch(event.target.value);
            setChosenPage(0);
          }}
          className={`min-h-12 w-full max-w-xl border-2 border-line bg-surface px-4 py-2 text-lg text-cream ${FOCUS_RING}`}
        />
      </div>

      <div role="group" aria-label="Filter entries" className="flex flex-wrap gap-3">
        {filters.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            aria-pressed={filter === value}
            onClick={() => {
              setChosenFilter(value);
              setChosenPage(0);
            }}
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

      <p aria-live="polite" className={hasPages ? 'text-lg text-muted' : 'sr-only'}>
        {hasPages
          ? `Showing ${formatCount(start + 1)} to ${formatCount(start + rows.length)} of ${formatCount(visible.length)}`
          : `Showing ${countLabel(visible.length, 'entry', 'entries')}`}
      </p>

      {visible.length > 0 ? (
        <div
          ref={scrollArea}
          role="region"
          aria-label="Your entries"
          tabIndex={0}
          className={`max-h-[560px] overflow-y-auto border-2 border-line bg-surface ${FOCUS_RING}`}
        >
          <ul>
            {rows.map((entry) => (
              <EntryRow key={entry.id} entry={entry} onToggle={onToggle} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="border-2 border-line bg-surface p-6 text-lg text-muted">
          No entries match. Try another word or choose All.
        </p>
      )}

      {hasPages && (
        <nav aria-label="Entry pages" className="flex flex-wrap gap-3">
          <PageButton label="Previous" isOff={page === 0} onClick={() => goToPage(page - 1)} />
          <PageButton label="Next" isOff={page === lastPage} onClick={() => goToPage(page + 1)} />
        </nav>
      )}
    </section>
  );
}
