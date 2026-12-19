import { CircleQuestionMark, KeyRound, Lock, Trash2, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JugnuFigure } from './components/JugnuMascot';
import { KeyDialog } from './components/KeyDialog';
import { ReflectionTab } from './components/ReflectionTab';
import { STEP_PANEL_ID, StepTabs, stepTabId } from './components/StepTabs';
import { SoundscapeControl } from './components/SoundscapeControl';
import { TwilightBackdrop } from './components/TwilightBackdrop';
import { Button, HasMovedContext } from './components/ui';
import { YearTab } from './components/YearTab';
import { useGardenChimes } from './hooks/useGardenChimes';
import { GUIDE_BUTTON_ID, useGuide, type GuideControl } from './hooks/useGuide';
import { useWorkspace, type TaskName, type Workspace } from './hooks/useWorkspace';
import { createAmbientAudio } from './services/ambientAudio';

/** These steps are downloaded when first opened. */
const AskTab = lazy(() => import('./components/AskTab').then((module) => ({ default: module.AskTab })));
const PlanTab = lazy(() => import('./components/PlanTab').then((module) => ({ default: module.PlanTab })));
const StoryTab = lazy(() => import('./components/StoryTab').then((module) => ({ default: module.StoryTab })));

const BUSY_TEXT: Record<TaskName, string> = {
  reflection: 'Jugnu is reading your year…',
  answer: 'Jugnu is looking through your entries…',
  reshape: 'Jugnu is rethinking that conclusion…',
  plan: 'Jugnu is drafting your plan…',
  story: 'Jugnu is writing your story…',
};

function EmptyYear({ workspace }: { workspace: Workspace }) {
  const { openSample, openTab } = workspace.actions;
  return (
    <div className="max-w-3xl space-y-6">
      <JugnuFigure state="dim" className="size-32" />
      <h2 className="font-display text-4xl font-extrabold sm:text-5xl">Nothing to light up yet</h2>
      <p className="text-xl text-muted">Bring some notes first, or open a sample year to see how this works.</p>
      <div className="flex flex-wrap gap-4">
        <Button variant="primary" onClick={() => void openSample('rich')}>
          Try Rich Year
        </Button>
        <Button onClick={() => void openSample('thin')}>Try Thin Evidence</Button>
        <Button onClick={() => void openTab('year')}>Add my own notes</Button>
      </div>
    </div>
  );
}

function CurrentTab({ workspace, guide }: { workspace: Workspace; guide: GuideControl }) {
  const { tab, entries, reflection, plan, story, busy } = workspace;
  if (tab === 'year') return <YearTab workspace={workspace} guide={guide} />;
  if (entries.length === 0) return <EmptyYear workspace={workspace} />;
  if (!reflection && busy.length === 0) {
    return (
      <div className="max-w-3xl space-y-6">
        <h2 className="font-display text-4xl font-extrabold">This step did not finish</h2>
        <Button variant="primary" onClick={() => void workspace.actions.openTab(tab)}>
          Try again
        </Button>
      </div>
    );
  }
  const isWaiting =
    !reflection || (tab === 'plan' && !plan && busy.includes('plan')) || (tab === 'story' && !story && busy.includes('story'));
  if (isWaiting) {
    return (
      <div className="flex min-h-80 flex-col items-start justify-center gap-6">
        <JugnuFigure state="bright" className="size-32" />
        <p className="font-display text-3xl font-bold">{BUSY_TEXT[busy[0] ?? 'reflection']}</p>
      </div>
    );
  }
  if (tab === 'reflection') return <ReflectionTab workspace={workspace} />;
  if (tab === 'ask') return <AskTab workspace={workspace} />;
  if (tab === 'plan') return <PlanTab workspace={workspace} />;
  return <StoryTab workspace={workspace} />;
}

const BADGE = {
  live: { text: (provider: string) => `Live ${provider}`, look: 'border-amber text-amber' },
  waiting: { text: (provider: string) => `${provider} is reading…`, look: 'border-line text-cream' },
  demo: { text: () => 'Demo Mode (Click to add free key)', look: 'border-coral text-coral' },
};

function NoticeText({ text, onDismiss }: { text: string; onDismiss: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <p>{text}</p>
      <button type="button" aria-label="Dismiss message" className="cursor-pointer p-1" onClick={onDismiss}>
        <X aria-hidden size={24} />
      </button>
    </div>
  );
}

export function App() {
  const workspace = useWorkspace();
  const { tab, busy, notice, entries, insights, reflection, garden, lastSource, connection, wipes, actions } = workspace;
  const [isKeyOpen, setIsKeyOpen] = useState(false);
  const guide = useGuide({ size: entries.length, sample: workspace.sample });
  const isGuideShown = tab === 'year' && guide.isOpen;
  const [audio] = useState(createAmbientAudio);
  useGardenChimes(garden, audio);
  const jarCount = [...entries, ...insights].filter((item) => item.isPrivate).length;
  const badge = BADGE[reflection?.provenance.reason === 'waiting' ? 'waiting' : (lastSource ?? 'live')];
  const currentTask = busy[0];
  // The first page load must leave focus at the top, so the skip link comes first.
  const [hasMoved, setHasMoved] = useState(false);
  if (tab !== 'year' && !hasMoved) setHasMoved(true);

  // A step opened from further down the page starts at its own top, not halfway through.
  const steps = useRef<HTMLDivElement>(null);
  const lastTab = useRef(tab);
  useEffect(() => {
    if (lastTab.current === tab) return;
    lastTab.current = tab;
    if (steps.current && steps.current.getBoundingClientRect().top < 0) steps.current.scrollIntoView();
  }, [tab]);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-8">
      <TwilightBackdrop />
      <a
        href="#main-content"
        className="no-print absolute top-4 left-4 z-10 -translate-y-24 bg-cream px-6 py-3 text-lg font-bold text-night focus:translate-y-0"
      >
        Skip to main content
      </a>
      <header className="no-print flex flex-wrap items-center justify-between gap-4 py-6">
        <div className="flex items-center gap-4">
          <JugnuFigure state="bright" className="size-16" />
          <div>
            <h1 className="font-display text-4xl leading-none font-extrabold">Jugnu</h1>
            <p className="mt-1 text-lg text-muted">Your year, in honest light</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            id={GUIDE_BUTTON_ID}
            size="small"
            aria-expanded={isGuideShown}
            onClick={() => {
              if (isGuideShown) {
                guide.hide();
                return;
              }
              if (tab !== 'year') void actions.openTab('year');
              guide.open();
            }}
          >
            <CircleQuestionMark aria-hidden size={18} /> Guide
          </Button>
          <SoundscapeControl audio={audio} onProblem={(message) => actions.notify(message, true)} />
          <p className="inline-flex min-h-11 items-center gap-2 border-2 border-private bg-surface px-3 text-base font-bold text-private">
            <Lock aria-hidden size={18} /> Secret Jar: {jarCount}
          </p>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setIsKeyOpen(true)}
            className={`inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 bg-surface px-3 py-2 text-base font-bold hover:border-cream hover:text-cream ${badge.look}`}
          >
            <KeyRound aria-hidden size={18} />
            {badge.text(connection.provider)}
            <span className="sr-only">. Change AI key</span>
          </button>
        </div>
      </header>

      {notice?.isProblem && (
        <div role="alert" className="no-print sticky top-0 z-20 mb-4 border-2 border-coral bg-night p-4 text-lg font-bold">
          <NoticeText text={notice.text} onDismiss={actions.clearNotice} />
        </div>
      )}

      <div ref={steps} className="bg-night">
        <StepTabs current={tab} onOpen={(id) => void actions.openTab(id)} />
      </div>

      {/* Sticks on the first step, so loading a sample from further down the page is still visible. */}
      <div role="status" aria-live="polite" className={`no-print z-10 ${tab === 'year' ? 'sticky top-0' : ''}`}>
        {(currentTask || (notice && !notice.isProblem)) && (
          <div className="mt-4 space-y-1 border-2 border-amber bg-surface p-4 text-lg">
            {notice && !notice.isProblem && <NoticeText text={notice.text} onDismiss={actions.clearNotice} />}
            {currentTask && <p className="text-amber">{BUSY_TEXT[currentTask]}</p>}
          </div>
        )}
      </div>

      <main id="main-content" tabIndex={-1} className="pt-10 outline-none">
        <div role="tabpanel" id={STEP_PANEL_ID} aria-labelledby={stepTabId(tab)}>
          <HasMovedContext value={hasMoved}>
            {/* A step that cannot download says so, and the header and other steps stay usable. */}
            <ErrorBoundary key={`${tab}-${wipes}`}>
              <Suspense fallback={<p className="text-xl text-muted">Opening this step…</p>}>
                <CurrentTab workspace={workspace} guide={guide} />
              </Suspense>
            </ErrorBoundary>
          </HasMovedContext>
        </div>
      </main>

      <footer className="no-print mt-16 max-w-3xl space-y-4 text-base text-muted">
        <p>
          Live results send your notes to {connection.provider}. Free plans may use them to improve their products, so leave out
          anything you would not want shared with them. Jugnu itself never saves them.
        </p>
        <Button
          size="small"
          onClick={() => {
            guide.forget();
            actions.wipeAll();
          }}
        >
          <Trash2 aria-hidden size={18} /> Clear key and wipe data
        </Button>
      </footer>

      {isKeyOpen && (
        <KeyDialog
          onClose={() => setIsKeyOpen(false)}
          onConnect={(next) => {
            setIsKeyOpen(false);
            void actions.connect(next);
          }}
        />
      )}
    </div>
  );
}
