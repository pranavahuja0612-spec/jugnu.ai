import { useRef, type KeyboardEvent } from 'react';
import type { TabId } from '../hooks/useWorkspace';

const TABS: { id: TabId; label: string; short: string }[] = [
  { id: 'year', label: 'Your Year', short: 'Year' },
  { id: 'reflection', label: 'Reflection', short: 'Reflect' },
  { id: 'ask', label: 'Ask & Reshape', short: 'Ask' },
  { id: 'plan', label: 'Plan', short: 'Plan' },
  { id: 'story', label: 'Story', short: 'Story' },
];

/** One panel stays on the page and shows whichever step is open, so aria-controls always has a target. */
export const STEP_PANEL_ID = 'step-panel';
export const stepTabId = (id: TabId) => `step-tab-${id}`;

/** Where each key moves focus, wrapping at both ends. */
const NEXT_INDEX: Record<string, (index: number) => number> = {
  ArrowLeft: (index) => (index - 1 + TABS.length) % TABS.length,
  ArrowRight: (index) => (index + 1) % TABS.length,
  Home: () => 0,
  End: () => TABS.length - 1,
};

interface StepTabsProps {
  current: TabId;
  onOpen: (id: TabId) => void;
}

/**
 * The five steps as WAI-ARIA tabs with manual activation: arrow keys only move focus, and
 * Enter, Space, or a click opens the step. Opening a step can start an AI request, so moving
 * past one must not trigger it.
 */
export function StepTabs({ current, onOpen }: StepTabsProps) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const moveFocus = (event: KeyboardEvent, index: number) => {
    // Leave browser shortcuts such as Alt+Left alone.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = NEXT_INDEX[event.key]?.(index);
    if (next === undefined) return;
    event.preventDefault();
    buttons.current[next]?.focus();
  };

  return (
    <div role="tablist" aria-label="Steps" className="no-print grid grid-cols-5 border-2 border-line">
      {TABS.map(({ id, label, short }, index) => {
        const isSelected = id === current;
        return (
          <button
            key={id}
            ref={(button) => {
              buttons.current[index] = button;
            }}
            type="button"
            role="tab"
            id={stepTabId(id)}
            aria-label={`Step ${index + 1}: ${label}`}
            aria-selected={isSelected}
            aria-controls={STEP_PANEL_ID}
            tabIndex={isSelected ? 0 : -1}
            onKeyDown={(event) => moveFocus(event, index)}
            onClick={(event) => {
              // Safari does not focus a clicked button by itself.
              event.currentTarget.focus();
              onOpen(id);
            }}
            className={`flex min-h-14 w-full cursor-pointer items-center justify-center px-1 py-3 text-base font-bold transition-colors sm:text-xl ${
              isSelected ? 'bg-amber text-night' : 'text-cream hover:bg-raised'
            }`}
          >
            <span className="sm:hidden">{short}</span>
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
