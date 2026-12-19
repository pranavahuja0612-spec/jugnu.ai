import { X } from 'lucide-react';
import { useState } from 'react';
import { AskTab } from './components/AskTab';
import { JugnuFigure } from './components/JugnuMascot';
import { KeyDialog } from './components/KeyDialog';
import { PlanTab } from './components/PlanTab';
import { ReflectionTab } from './components/ReflectionTab';
import { STEP_PANEL_ID, StepTabs, stepTabId } from './components/StepTabs';
import { StoryTab } from './components/StoryTab';
import { Button, HasMovedContext } from './components/ui';
import { YearTab } from './components/YearTab';
import { useWorkspace, type TaskName, type Workspace } from './hooks/useWorkspace';

/** The key button only appears at /?connect, so visitors never see it. */
const OWNER_MODE = new URLSearchParams(window.location.search).has('connect');

const BUSY_TEXT: Record<TaskName, string> = {
  reflection: 'Jugnu is reading your year…',
  answer: 'Jugnu is looking through your entries…',
  reshape: 'Jugnu is rethinking that conclusion…',
  plan: 'Jugnu is drafting your plan…',
  story: 'Jugnu is writing your story…',
};

function EmptyYear({ workspace }: { workspace: Workspace }) {
  const { openSample, openTab } = workspace.actions;
  const trySample = (id: 'rich' | 'thin') => {
    openSample(id);
    void openTab(workspace.tab);
  };
  return (
    <div className="max-w-3xl space-y-6">
      <JugnuFigure state="dim" className="size-32" />
      <h2 className="font-display text-4xl font-extrabold sm:text-5xl">Nothing to light up yet</h2>
      <p className="text-xl text-muted">Bring some notes first, or open a sample year to see how this works.</p>
      <div className="flex flex-wrap gap-4">
        <Button variant="primary" onClick={() => trySample('rich')}>
          Try Rich Year
        </Button>
        <Button onClick={() => trySample('thin')}>Try Thin Evidence</Button>
        <Button onClick={() => void openTab('year')}>Add my own notes</Button>
      </div>
    </div>
  );
}

function CurrentTab({ workspace }: { workspace: Workspace }) {
  const { tab, entries, reflection, plan, story, busy } = workspace;
  if (tab === 'year') return <YearTab workspace={workspace} />;
  if (entries.length === 0) return <EmptyYear workspace={workspace} />;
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

export function App() {
  const workspace = useWorkspace();
  const { tab, busy, notice, reflection, connection, actions } = workspace;
  const [isKeyOpen, setIsKeyOpen] = useState(false);
  const showsLive = reflection?.provenance.source !== 'demo';
  const currentTask = busy[0];
  // The first page load must leave focus at the top, so the skip link comes first.
  const [hasMoved, setHasMoved] = useState(false);
  if (tab !== 'year' && !hasMoved) setHasMoved(true);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 sm:px-8">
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
        <div className="flex items-center gap-3">
          <span className={`border-2 px-3 py-2 text-base font-bold ${showsLive ? 'border-amber text-amber' : 'border-line text-cream'}`}>
            {showsLive ? `Live ${connection.provider}` : 'Demo mode'}
          </span>
          {OWNER_MODE && (
            <Button size="small" onClick={() => setIsKeyOpen(true)}>
              API key
            </Button>
          )}
        </div>
      </header>

      <StepTabs current={tab} onOpen={(id) => void actions.openTab(id)} />

      <div role="status" aria-live="polite" className="no-print">
        {currentTask && <p className="mt-4 text-lg text-amber">{BUSY_TEXT[currentTask]}</p>}
        {notice && (
          <div className="mt-4 flex items-start justify-between gap-4 border-2 border-coral p-4 text-lg">
            <p>{notice}</p>
            <button type="button" aria-label="Dismiss message" className="cursor-pointer p-1" onClick={() => actions.setNotice(null)}>
              <X aria-hidden size={24} />
            </button>
          </div>
        )}
      </div>

      <main id="main-content" tabIndex={-1} className="pt-10 outline-none">
        <div role="tabpanel" id={STEP_PANEL_ID} aria-labelledby={stepTabId(tab)}>
          <HasMovedContext value={hasMoved}>
            <CurrentTab workspace={workspace} />
          </HasMovedContext>
        </div>
      </main>

      <footer className="no-print mt-16 max-w-3xl text-base text-muted">
        Live results send your notes to {connection.provider}. Free plans may use them to improve their products, so leave out
        anything you would not want shared with them. Jugnu itself saves nothing.
      </footer>

      {isKeyOpen && (
        <KeyDialog
          onClose={() => setIsKeyOpen(false)}
          onConnect={(next) => {
            actions.connect(next);
            setIsKeyOpen(false);
          }}
        />
      )}
    </div>
  );
}
