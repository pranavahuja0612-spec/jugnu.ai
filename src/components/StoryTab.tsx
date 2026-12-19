import type { Workspace } from '../hooks/useWorkspace';
import type { Insight, Story } from '../types';
import { formatDate } from '../utils/dates';
import { countLabel } from '../utils/labels';
import { holdsNote, scrubStory } from '../utils/privacy';
import { chapterQuote, downloadText, exportStory, type ExportFormat } from '../utils/storyExport';
import { JugnuMascot } from './JugnuMascot';
import { Button, SourceTag, TabHeading } from './ui';

const FILE_NAME = 'jugnu-year-in-review';

interface StoryCardProps {
  story: Story;
  shareable: Insight[];
  isStale: boolean;
}

function StoryCard({ story, shareable, isStale }: StoryCardProps) {
  return (
    <article
      className={`space-y-10 bg-cream p-6 text-night sm:p-12 ${isStale ? 'no-print opacity-40' : 'print-story'}`}
    >
      <h3 className="font-display text-5xl leading-tight font-bold text-balance sm:text-6xl">{story.title}</h3>
      {story.opening && <p className="text-2xl leading-relaxed">{story.opening}</p>}
      {story.chapters.map((chapter) => {
        const evidence = chapterQuote(chapter.insightId, shareable);
        return (
          <section key={chapter.insightId} className="space-y-4 border-t-2 border-night pt-8">
            <h4 className="font-display text-3xl leading-snug font-bold">{chapter.heading}</h4>
            <p className="text-xl leading-relaxed">{chapter.body}</p>
            {evidence && (
              <figure className="space-y-2 pt-2">
                <blockquote className="font-serif text-2xl leading-relaxed italic">“{evidence.quote}”</blockquote>
                <figcaption className="text-lg font-semibold">{formatDate(evidence.date)}</figcaption>
              </figure>
            )}
          </section>
        );
      })}
      {story.closing && (
        <p className="border-t-2 border-night pt-8 text-2xl leading-relaxed">{story.closing}</p>
      )}
    </article>
  );
}

export function StoryTab({ workspace }: { workspace: Workspace }) {
  const { story, privacy, storyStale, busy, actions } = workspace;
  const { shareableInsights, excludedEntries, excludedInsights, excludedTotal } = privacy;
  const isBusy = busy.includes('story');
  // Checked again here, so an out-of-date story never shows or exports words that have since become private.
  const safeStory = story && scrubStory(story.value, privacy);
  const heldNotes = workspace.insights.filter(holdsNote).length;
  const hasShareable = shareableInsights.length > 0;
  const exportDisabled = storyStale || isBusy;
  const insightReason = excludedInsights === 1 ? 'relies on them or is locked' : 'rely on them or are locked';

  const copyStory = async (current: Story) => {
    try {
      await navigator.clipboard.writeText(exportStory(current, shareableInsights, 'txt'));
      actions.notify('Story copied.');
    } catch {
      actions.notify('Copy was blocked. Use Download .txt instead.', true);
    }
  };

  const downloadStory = (current: Story, format: ExportFormat) =>
    downloadText(exportStory(current, shareableInsights, format), `${FILE_NAME}.${format}`);

  return (
    <div className="space-y-10">
      <div className="no-print">
        <TabHeading title="Your story, safe to share" lead="Private items are removed before a word is written." />
      </div>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <aside aria-label="Privacy and sharing" className="no-print space-y-6 lg:order-last">
          <div className="space-y-4 border-2 border-private bg-surface p-6">
            <JugnuMascot
              state="private"
              label={`Privacy Check: ${countLabel(excludedTotal, 'private item')} excluded`}
            />
            <p className="text-lg text-cream">
              {countLabel(excludedEntries, 'locked entry', 'locked entries')} and{' '}
              {countLabel(excludedInsights, 'insight')} that {insightReason}.
            </p>
            {heldNotes > 0 && (
              <p className="text-lg text-cream">
                {countLabel(heldNotes, 'reshaped insight')} with your own note stays out until you tick “OK to share” on its card.
              </p>
            )}
          </div>

          {hasShareable && story && safeStory && (
            <div className="space-y-6">
              {storyStale && (
                <div className="space-y-5 border-2 border-coral bg-raised p-6">
                  <p role="status" className="text-xl font-semibold text-cream">
                    Your locks or insights changed. Refresh before you share.
                  </p>
                  <Button
                    variant="primary"
                    className="w-full"
                    disabled={isBusy}
                    onClick={() => actions.buildStory()}
                  >
                    Refresh Story
                  </Button>
                </div>
              )}
              <div className="grid gap-3">
                <Button variant="secondary" disabled={exportDisabled} onClick={() => void copyStory(safeStory)}>
                  Copy
                </Button>
                <Button variant="secondary" disabled={exportDisabled} onClick={() => downloadStory(safeStory, 'txt')}>
                  Download .txt
                </Button>
                <Button variant="secondary" disabled={exportDisabled} onClick={() => downloadStory(safeStory, 'md')}>
                  Download .md
                </Button>
                <Button variant="secondary" disabled={exportDisabled} onClick={() => window.print()}>
                  Print
                </Button>
              </div>
              <SourceTag provenance={story.provenance} />
            </div>
          )}
        </aside>

        {!hasShareable && (
          <div className="space-y-6 border-2 border-line bg-surface p-8">
            <p className="text-2xl leading-relaxed text-cream">
              {workspace.insights.length === 0
              ? 'There are no insights to tell a story with yet. Add a few more notes and reflect again.'
              : 'Everything here is private, so there is nothing to share. Unlock an entry or insight to build a story.'}
            </p>
            <Button variant="primary" onClick={() => actions.openTab('reflection')}>
              Go to reflection
            </Button>
          </div>
        )}

        {hasShareable && !story && !isBusy && (
          <div className="space-y-6 border-2 border-line bg-surface p-8">
            <p className="text-2xl leading-relaxed text-cream">
              Your story will use {countLabel(shareableInsights.length, 'insight')} you have left open.
            </p>
            <Button variant="primary" onClick={() => actions.buildStory()}>
              Write my story
            </Button>
          </div>
        )}

        {hasShareable && story && safeStory && (
          <div className="space-y-4">
            {storyStale && <p className="no-print text-2xl font-bold text-coral">Out of date</p>}
            <StoryCard story={safeStory} shareable={shareableInsights} isStale={storyStale} />
          </div>
        )}
      </div>
    </div>
  );
}
