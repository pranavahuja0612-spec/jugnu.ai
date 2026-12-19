import { describe, expect, it } from 'vitest';
import { DEMO_REFLECTIONS } from '../data/demoResults';
import { loadSample } from '../data/samples';
import { demoStory } from '../services/demoEngine';
import { buildInsights } from './evidence';
import { getPrivacyView, scrubStory } from './privacy';
import { exportStory } from './storyExport';

describe('full story export', () => {
  const entries = loadSample('rich');
  const insights = buildInsights(DEMO_REFLECTIONS.rich.insights, entries);
  const exportWith = (lockedTitle: string) => {
    const view = getPrivacyView(
      entries,
      insights.map((insight) => ({ ...insight, isPrivate: insight.title === lockedTitle })),
    );
    const story = scrubStory(demoStory(view.shareableInsights, view.openEntries), view);
    return exportStory(story, view.shareableInsights, 'md');
  };

  it('leaves out both pre-locked entries', () => {
    expect(exportWith('')).not.toMatch(/burnout|doctor|anxiety|two weeks off|bluebird|income|1,40,000|45,000/i);
  });

  it('removes people named in a locked insight from every chapter', () => {
    expect(exportWith('')).toContain('Meera');
    expect(exportWith('Meera and Papa are in your lighter entries')).not.toMatch(/Meera|Papa/);
  });
});
