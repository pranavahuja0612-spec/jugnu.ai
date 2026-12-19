import { useCallback, useState } from 'react';
import type { SampleId } from '../utils/labels';

export const GUIDE_TITLE_ID = 'guide-title';
export const GUIDE_BUTTON_ID = 'guide-button';
/** The one thing Jugnu keeps between visits: that the guide was hidden. */
const STORAGE_KEY = 'jugnu-guide';

/** Storage can be blocked or full. The guide then works the same, and the choice lasts until a refresh. */
function readHidden(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'hidden';
  } catch {
    return false;
  }
}
function saveHidden(isHidden: boolean) {
  try {
    if (isHidden) localStorage.setItem(STORAGE_KEY, 'hidden');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Not being able to remember the choice is fine.
  }
}

/** The notes on the page when the guide was reopened over them. */
interface Loaded {
  size: number;
  sample: { id: SampleId } | null;
}

/** The guide shows until it is hidden or notes are loaded. Reopened over loaded notes, it closes when they are replaced. */
export function useGuide({ size, sample }: Loaded) {
  const [isHidden, setIsHidden] = useState(readHidden);
  const [openedOver, setOpenedOver] = useState<Loaded | null>(null);
  const isOpen = size === 0 ? !isHidden : openedOver?.size === size && openedOver.sample === sample;

  const open = useCallback(() => {
    setIsHidden(false);
    saveHidden(false);
    setOpenedOver({ size, sample });
    requestAnimationFrame(() => document.getElementById(GUIDE_TITLE_ID)?.focus());
  }, [size, sample]);
  const hide = useCallback(() => {
    setIsHidden(true);
    saveHidden(true);
    setOpenedOver(null);
    // If focus was inside the guide it has nowhere to go, so it moves to the button that brings the guide back.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.getElementById(GUIDE_BUTTON_ID)?.focus();
    });
  }, []);
  /** Drops the remembered choice as well, as part of wiping everything. */
  const forget = useCallback(() => {
    setIsHidden(false);
    saveHidden(false);
    setOpenedOver(null);
  }, []);
  return { isOpen, open, hide, forget };
}

export type GuideControl = ReturnType<typeof useGuide>;
