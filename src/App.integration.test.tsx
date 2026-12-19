// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { STARTER_QUESTIONS } from './data/demoResults';
import type { Connection } from './services/connections';
import './test/setup';

const refuse = () => Promise.reject(Object.assign(new Error('off'), { status: 401 }));
/** Stands in for the model. By default every call is refused, so the app uses its labelled demo results. */
const model = vi.hoisted(() => ({
  generate: (_request: { prompt: string; signal: AbortSignal }): Promise<string> => Promise.reject(new Error('not set')),
}));
vi.mock('./services/connections', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/connections')>();
  return {
    ...actual,
    connectionFor: (key = ''): Connection => ({
      provider: actual.detectProvider(key) ?? 'Gemini',
      routes: [{ model: 'test', generate: (request) => model.generate(request) }],
      entryTokenBudget: 30_000,
    }),
  };
});

vi.setConfig({ testTimeout: 30_000 });

const consoleError = vi.spyOn(console, 'error');
const rejected = vi.fn();
beforeEach(() => {
  model.generate = refuse;
  consoleError.mockClear();
  rejected.mockClear();
  localStorage.clear();
  process.on('unhandledRejection', rejected);
});
afterEach(() => {
  process.off('unhandledRejection', rejected);
  expect(consoleError).not.toHaveBeenCalled();
  expect(rejected).not.toHaveBeenCalled();
});

const STEPS = ['Step 1: Your Year', 'Step 2: Reflection', 'Step 3: Ask & Reshape', 'Step 4: Plan', 'Step 5: Story'] as const;
type StepName = (typeof STEPS)[number];
const STEP_HEADINGS: Record<StepName, string> = {
  'Step 1: Your Year': 'Bring your year',
  'Step 2: Reflection': 'What your year shows',
  'Step 3: Ask & Reshape': 'Ask, or push back',
  'Step 4: Plan': 'A plan you can keep',
  'Step 5: Story': 'Your story, safe to share',
};
const EXPORTS = ['Copy', 'Download .txt', 'Download .md', 'Print'];
const SHOPS_INSIGHT = 'Shops came through people, not features';

const startApp = () => {
  const user = userEvent.setup();
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  return user;
};
const button = (name: string) => screen.getByRole('button', { name });
const step = (name: StepName) => screen.getByRole('tab', { name });

async function openStep(user: UserEvent, name: StepName) {
  await user.click(step(name));
  await screen.findByRole('heading', { level: 2, name: STEP_HEADINGS[name] });
}

/** A sample opens its own Reflection, with no second click. */
async function openSample(user: UserEvent, name: 'Try Rich Year' | 'Try Thin Evidence') {
  await user.click(button(name));
  await screen.findByRole('heading', { level: 2, name: STEP_HEADINGS['Step 2: Reflection'] });
}

/** The garden opens first. The list of every insight card is one click away. */
async function openList(user: UserEvent) {
  await openStep(user, 'Step 2: Reflection');
  await user.click(button('Evidence List'));
}
const landmark = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}, `) });

async function refreshStory(user: UserEvent) {
  await user.click(button('Refresh Story'));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Refresh Story' })).not.toBeInTheDocument());
}

describe('Sample buttons', () => {
  it.each([
    ['Try Rich Year', 'Loaded 27 entries from Rich Year. 2 locked in your Secret Jar.', 'Rich Year: 27 entries, 2 locked in your Secret Jar'],
    ['Try Thin Evidence', 'Loaded 4 entries from Thin Evidence. 0 locked in your Secret Jar.', 'Thin Evidence: 4 entries, 0 locked in your Secret Jar'],
  ] as const)('%s says what it loaded at once, then opens every step', async (name, banner, summary) => {
    let answer = () => {};
    model.generate = () => new Promise((_resolve, reject) => (answer = () => reject(Object.assign(new Error('off'), { status: 403 }))));
    const user = startApp();
    await user.click(button(name));
    expect(screen.getByRole('status')).toHaveTextContent(banner);
    expect(screen.getByRole('status')).toHaveTextContent('Jugnu is reading your year');
    expect(screen.getByRole('region', { name: 'Loaded now' })).toHaveTextContent(summary);

    model.generate = refuse;
    await waitFor(() => {
      answer();
      expect(step('Step 2: Reflection')).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.getByRole('region', { name: 'Your night garden' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Plain admission: where evidence is thin' })).toBeVisible();
    for (const next of STEPS.slice(2)) await openStep(user, next);
    expect(await screen.findByRole('article')).toBeVisible();
    await openStep(user, 'Step 1: Your Year');
    expect(screen.getByText(summary)).toBeVisible();
  });

  it('shows a labelled demo while the live answer is slow, then swaps in the live one', async () => {
    let answer: (text: string) => void = () => {};
    model.generate = () => new Promise((resolve) => (answer = resolve));
    const user = startApp();
    await user.click(button('Try Thin Evidence'));
    expect(await screen.findByText('Demo result', {}, { timeout: 4_000 })).toBeVisible();
    expect(button('Gemini is reading…. Change AI key')).toBeVisible();

    const cite = (entryId: string, quote: string) => ({ entryId, quote });
    answer(
      JSON.stringify({
        insights: [
          {
            kind: 'pattern', title: 'Testing kept slipping', finding: 'Testing came up twice.', lifeArea: 'work', confidence: 'strong',
            evidence: [cite('E1', 'Some confusion about who owns testing.')],
          },
        ],
        admissions: [{ gap: 'Why testing was late.', wouldHelp: 'A note after each release.' }],
      }),
    );
    await screen.findByText(/live reading is in/);
    await user.click(button('Evidence List'));
    const card = await screen.findByRole('article', { name: 'Testing kept slipping' });
    expect(within(card).getByText('Thin evidence')).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('live reading is in');
    expect(screen.queryByText('Demo result')).not.toBeInTheDocument();
    expect(button('Live Gemini. Change AI key')).toBeVisible();
  });

  it('keeps work done on the demo when the live answer arrives late', async () => {
    let answer: (text: string) => void = () => {};
    model.generate = () => new Promise((resolve) => (answer = resolve));
    const user = startApp();
    await user.click(button('Try Rich Year'));
    await screen.findByText('Demo result', {}, { timeout: 4_000 });
    await user.click(button('Evidence List'));
    await user.click(button('Mark private: In July, you cut instead of adding'));
    answer(JSON.stringify({ insights: [], admissions: [] }));
    expect(await screen.findByText(/your version was kept/)).toBeVisible();
    expect(button('Unlock: In July, you cut instead of adding')).toBeVisible();
  });
});

describe('Cancelling requests', () => {
  /** A model that never answers. Returns whether each request so far has been cancelled. */
  const hang = () => {
    const signals: AbortSignal[] = [];
    model.generate = ({ signal }) => {
      signals.push(signal);
      return new Promise(() => undefined);
    };
    return () => signals.map((signal) => signal.aborted);
  };

  it.each<[string, (user: UserEvent) => Promise<void>, boolean[]]>([
    [
      'switching sample',
      async (user) => {
        await user.click(button('Guide'));
        await user.click(button('Try Thin Evidence'));
      },
      [true, false],
    ],
    ['clearing', (user) => user.click(button('Clear all')), [true]],
    ['locking an entry', (user) => user.click(screen.getAllByRole('button', { name: /^Mark private/ })[0]!), [true]],
    [
      'adding notes',
      async (user) => {
        await user.type(screen.getByRole('textbox', { name: /notes/i }), '2026-11-02 Walked by the lake with my sister.');
        await user.click(button('Add notes'));
      },
      [true],
    ],
  ])('stops the request when %s', async (_change, change, expected) => {
    const cancelled = hang();
    const user = startApp();
    await user.click(button('Try Rich Year'));
    await waitFor(() => expect(cancelled()).toEqual([false]));
    await change(user);
    await waitFor(() => expect(cancelled()).toEqual(expected));
    expect(step('Step 1: Your Year')).toHaveAttribute('aria-selected', 'true');
  });

  it('stops the old question when a new one is asked', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await openStep(user, 'Step 3: Ask & Reshape');
    const cancelled = hang();
    await user.click(button(STARTER_QUESTIONS[0]));
    await waitFor(() => expect(cancelled()).toEqual([false]));
    await user.click(button(STARTER_QUESTIONS[1]));
    await waitFor(() => expect(cancelled()).toEqual([true, false]));
  });
});

describe('AI key button', () => {
  it('says when the demo is in use, and opens a dialog that recognises each kind of key', async () => {
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function showModal() {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function close() {
      this.open = false;
    };
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await user.click(button('Demo Mode (Click to add free key). Change AI key'));
    const field = within(screen.getByRole('dialog', { name: 'Add a free AI key' })).getByLabelText('API key');
    for (const [prefix, provider] of [['AIza', 'Gemini'], ['gsk_', 'Groq'], ['sk-or-', 'OpenRouter']] as const) {
      await user.clear(field);
      await user.type(field, prefix + 'x'.repeat(30));
      expect(screen.getByText(new RegExp(`^${provider} key found`))).toBeVisible();
    }
    await user.click(button('Connect'));
    expect(await screen.findByRole('heading', { name: 'What your year shows' })).toBeVisible();
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('sk-or-');
  });
});

describe('Clear key and wipe data', () => {
  it('drops the key, notes, results, half-typed text, and saved answers', async () => {
    const generate = vi.fn(() => Promise.resolve(JSON.stringify({ insights: [], admissions: [] })));
    model.generate = generate;
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await user.click(button('Live Gemini. Change AI key'));
    await user.type(within(screen.getByRole('dialog')).getByLabelText('API key'), 'gsk_' + 'x'.repeat(30));
    await user.click(button('Connect'));
    expect(await screen.findByRole('button', { name: 'Live Groq. Change AI key' })).toBeVisible();
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2));
    await openStep(user, 'Step 1: Your Year');
    await user.type(screen.getByRole('textbox', { name: 'Paste your notes' }), 'Half a secret');

    await user.click(button('Clear key and wipe data'));
    expect(screen.getByRole('status')).toHaveTextContent('Key cleared and data wiped');
    expect(button('Live Gemini. Change AI key')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Paste your notes' })).toHaveValue('');
    expect(screen.queryByRole('region', { name: 'Loaded now' })).not.toBeInTheDocument();
    expect(screen.getByText('Secret Jar: 0')).toBeVisible();

    // The same sample with the same model is asked again, because no answer was kept.
    await openSample(user, 'Try Rich Year');
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it('cancels a request that is still running', async () => {
    let signal: AbortSignal | undefined;
    model.generate = (request) => {
      signal = request.signal;
      return new Promise(() => undefined);
    };
    const user = startApp();
    await user.click(button('Try Rich Year'));
    await waitFor(() => expect(signal?.aborted).toBe(false));
    await user.click(button('Clear key and wipe data'));
    expect(signal?.aborted).toBe(true);
  });
});

describe('Problems', () => {
  it('announces unreadable notes in an alert', async () => {
    const user = startApp();
    await user.type(screen.getByRole('textbox', { name: 'Paste your notes' }), 'asdfgh qwrtzx sdfghj');
    await user.click(button('Add notes'));
    expect(screen.getByRole('alert')).toHaveTextContent('I can’t make sense of that text');
  });
});

describe('Story privacy', () => {
  it('leaves locked entries out, then blocks sharing until the story is refreshed after a new lock', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await openStep(user, 'Step 1: Your Year');
    expect(button('Private, entry E4')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Private, entry E6')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('Mark private, entry E5'));
    expect(button('Private, entry E5')).toHaveAttribute('aria-pressed', 'true');

    await openStep(user, 'Step 5: Story');
    const story = await screen.findByRole('article');
    // Three locked entries, and the three insights that quote them.
    expect(screen.getByText('Privacy Check: 6 private items excluded')).toBeVisible();
    expect(screen.getByText(/3 locked entries and 3 insights/)).toBeVisible();
    expect(story).not.toHaveTextContent(/burnout|doctor|anxiety|bluebird|1,?40,?000|45,?000|lake/i);
    expect(story).toHaveTextContent('The July cut');
    EXPORTS.forEach((name) => expect(button(name)).toBeEnabled());

    await openList(user);
    await user.click(button('Mark private: In July, you cut instead of adding'));
    expect(button('Unlock: In July, you cut instead of adding')).toHaveAttribute('aria-pressed', 'true');
    await openStep(user, 'Step 5: Story');
    EXPORTS.forEach((name) => expect(button(name)).toBeDisabled());

    await refreshStory(user);
    EXPORTS.forEach((name) => expect(button(name)).toBeEnabled());
    expect(screen.getByRole('article')).not.toHaveTextContent(/July cut|nine features/i);
  });
});

describe('Challenging an insight', () => {
  it('carries the reshaped version into the Reflection, the Plan, and the refreshed Story', async () => {
    const user = startApp();
    const note = 'Shops stayed because I phoned every owner back';
    await openSample(user, 'Try Rich Year');
    await openStep(user, 'Step 5: Story');
    expect(await screen.findByRole('article')).toHaveTextContent('Ten shops, mostly by word of mouth');
    await openStep(user, 'Step 4: Plan');
    expect(screen.getByText('Start asking every happy shop for one introduction')).toBeVisible();

    await openList(user);
    await user.click(button(`Challenge this: ${SHOPS_INSIGHT}`));
    expect(screen.getByRole('combobox', { name: 'Which conclusion?' })).toHaveDisplayValue(SHOPS_INSIGHT);
    const noteField = screen.getByRole('textbox', { name: 'What is wrong or missing?' });
    expect(noteField).toHaveFocus();
    await user.type(noteField, note);
    await user.click(button('Reshape this conclusion'));
    expect(await screen.findByText('Reshaped by you')).toBeVisible();

    await user.click(button('Back to the insights'));
    const card = await screen.findByRole('article', { name: note });
    expect(within(card).getByText('Reshaped by you')).toBeVisible();

    await openStep(user, 'Step 4: Plan');
    expect(await screen.findByText(`Act on your version: ${note}`)).toBeVisible();
    expect(screen.queryByText('Start asking every happy shop for one introduction')).not.toBeInTheDocument();

    await openList(user);
    await user.click(screen.getByRole('checkbox', { name: `OK to share: ${note}` }));
    await openStep(user, 'Step 5: Story');
    expect(button('Copy')).toBeDisabled();
    await refreshStory(user);
    expect(screen.getByRole('article')).toHaveTextContent(note);
    expect(screen.getByRole('article')).not.toHaveTextContent('Ten shops, mostly by word of mouth');
  });
});

describe('A note on a reshaped insight', () => {
  const note = 'The divorce is why the shops mattered so much';

  it('never reaches the story request, title, chapters, copy, or downloads unless ticked', async () => {
    const prompts: string[] = [];
    const chapters = Array.from({ length: 12 }, (_, index) => ({
      insightId: `I${index + 1}`, heading: `Chapter ${index + 1}`, body: 'I kept going.',
    }));
    // A model that lets the word slip into the title and a chapter, to prove the app removes it.
    model.generate = ({ prompt }) => {
      if (!prompt.startsWith('Write a shareable')) return refuse();
      prompts.push(prompt);
      const slipped = chapters.map((chapter, index) => (index ? chapter : { ...chapter, body: 'After the divorce I kept going.' }));
      return Promise.resolve(JSON.stringify({ title: 'My divorce year', opening: 'A year.', chapters: slipped, closing: 'Onward.' }));
    };
    const blobs: Blob[] = [];
    URL.createObjectURL = (blob) => `blob:${blobs.push(blob as Blob)}`;
    URL.revokeObjectURL = () => {};
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await openList(user);
    await user.click(button(`Challenge this: ${SHOPS_INSIGHT}`));
    await user.type(screen.getByRole('textbox', { name: 'What is wrong or missing?' }), note);
    await user.click(button('Reshape this conclusion'));
    expect(await screen.findByText('Reshaped by you')).toBeVisible();

    await openStep(user, 'Step 5: Story');
    const story = await screen.findByRole('article');
    expect(prompts.join()).not.toMatch(/divorc/i);
    expect(story).toHaveTextContent('A Year in Honest Light');
    expect(story).not.toHaveTextContent(/divorc/i);

    await user.click(button('Copy'));
    expect(await navigator.clipboard.readText()).not.toMatch(/divorc/i);
    await user.click(button('Download .txt'));
    await user.click(button('Download .md'));
    expect(blobs).toHaveLength(2);
    for (const blob of blobs) expect(await blob.text()).not.toMatch(/divorc/i);
    click.mockRestore();

    await openList(user);
    const tick = screen.getByRole('checkbox', { name: /^OK to share/ });
    expect(tick).not.toBeChecked();
    await user.click(tick);
    await openStep(user, 'Step 5: Story');
    await refreshStory(user);
    expect(prompts.at(-1)).toMatch(/divorce/);
  });
});

describe('Thin evidence', () => {
  it('admits what the entries cannot show and rates every insight as thin', async () => {
    const user = startApp();
    await openSample(user, 'Try Thin Evidence');
    await openList(user);

    const admission = screen.getByRole('region', { name: 'Plain admission: where evidence is thin' });
    expect(within(admission).getAllByRole('listitem').length).toBeGreaterThan(0);
    const insights = screen.getAllByRole('article');
    insights.forEach((insight) => expect(within(insight).getByText('Thin evidence')).toBeVisible());
    expect(screen.queryByText('Strong evidence')).not.toBeInTheDocument();
  });
});

describe('Asking a question', () => {
  it('answers a starter question with quotes from the entries', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await openStep(user, 'Step 3: Ask & Reshape');
    await user.click(button(STARTER_QUESTIONS[0]));

    const answer = await screen.findByRole('article');
    expect(answer).toHaveTextContent(STARTER_QUESTIONS[0]);
    expect(within(answer).getByText('Sleeping five hours. Snapped at Papa over nothing.')).toBeVisible();
    expect(answer).toHaveTextContent('entry E3');
    expect(within(answer).getByText('Demo result')).toBeVisible();
  });
});

describe('Landing guide', () => {
  const guide = () => screen.queryByRole('region', { name: 'How Jugnu works' });

  it('has one set of buttons, and "Add my own notes" moves focus to the notes box', async () => {
    const user = startApp();
    expect(guide()).toBeVisible();
    expect(within(guide()!).getAllByRole('listitem')).toHaveLength(3);
    for (const name of ['Try Rich Year', 'Try Thin Evidence', 'Add my own notes']) {
      expect(screen.getAllByRole('button', { name })).toHaveLength(1);
    }
    await user.click(button('Add my own notes'));
    expect(screen.getByRole('textbox', { name: 'Paste your notes' })).toHaveFocus();
  });

  it.each(['Try Rich Year', 'Try Thin Evidence'])('%s loads the sample, and the landing gives way to the notes', async (name) => {
    model.generate = () => new Promise(() => undefined);
    const user = startApp();
    await user.click(button(name));
    expect(await screen.findByRole('region', { name: 'Loaded now' })).toBeVisible();
    expect(guide()).not.toBeInTheDocument();
    expect(screen.queryByTestId('misty-garden')).not.toBeInTheDocument();
  });

  it('hides on Escape, remembers only that, and reopens from the header', async () => {
    const user = startApp();
    expect(button('Guide')).toHaveAttribute('aria-expanded', 'true');
    button('Try Rich Year').focus();
    await user.keyboard('{Escape}');
    expect(guide()).not.toBeInTheDocument();
    expect(screen.getByTestId('misty-garden')).toBeInTheDocument();
    expect(button('Guide')).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(button('Guide')).toHaveFocus());
    expect({ ...localStorage }).toEqual({ 'jugnu-guide': 'hidden' });

    cleanup();
    startApp();
    expect(guide()).not.toBeInTheDocument();
    await user.click(button('Guide'));
    expect(guide()).toBeVisible();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'How Jugnu works' })).toHaveFocus());
    expect(localStorage).toHaveLength(0);

    await user.click(button('Hide guide'));
    expect(guide()).not.toBeInTheDocument();
  });

  it('reopens over loaded notes, from any step', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await user.click(button('Guide'));
    expect(step('Step 1: Your Year')).toHaveAttribute('aria-selected', 'true');
    expect(guide()).toBeVisible();
    await openSample(user, 'Try Thin Evidence');
    await openStep(user, 'Step 1: Your Year');
    expect(guide()).not.toBeInTheDocument();
  });

  it('still works when the browser blocks storage', async () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const user = startApp();
    await user.click(button('Hide guide'));
    expect(guide()).not.toBeInTheDocument();
    blocked.mockRestore();
    full.mockRestore();
  });
});

describe('Empty state', () => {
  it('offers the samples when Reflection is opened without data', async () => {
    const user = startApp();
    await user.click(step('Step 2: Reflection'));
    expect(screen.getByRole('heading', { name: 'Nothing to light up yet' })).toBeVisible();
    expect(button('Try Thin Evidence')).toBeVisible();
    await openSample(user, 'Try Rich Year');
    expect(await screen.findByRole('heading', { name: 'What your year shows' })).toBeVisible();
  });
});

describe('Accessibility', () => {
  it('puts the skip link first in the tab order, pointing at the main content', async () => {
    const user = startApp();
    expect(document.body).toHaveFocus();
    await user.tab();
    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveFocus();
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  });

  it('links every step tab to the panel and labels the panel by the open step', () => {
    startApp();
    const tabs = within(screen.getByRole('tablist', { name: 'Steps' })).getAllByRole('tab');
    const panel = screen.getByRole('tabpanel', { name: 'Step 1: Your Year' });
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual(STEPS);
    tabs.forEach((tab) => expect(tab).toHaveAttribute('aria-controls', panel.id));
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1, -1]);
  });

  it('moves focus with arrow keys, Home, and End, and opens a step only on Enter or Space', async () => {
    const user = startApp();
    const [first, second, , fourth, last] = STEPS;
    step(first).focus();
    const moves: [string, StepName][] = [
      ['{ArrowRight}', second],
      ['{End}', last],
      ['{ArrowRight}', first],
      ['{ArrowLeft}', last],
      ['{ArrowLeft}', fourth],
      ['{Home}', first],
      ['{ArrowRight}', second],
    ];
    for (const [key, expected] of moves) {
      await user.keyboard(key);
      expect(step(expected)).toHaveFocus();
      expect(step(first)).toHaveAttribute('aria-selected', 'true');
    }

    await user.keyboard('{Enter}');
    expect(step(second)).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: second })).toBeVisible();
    await user.keyboard('{End} ');
    expect(step(last)).toHaveAttribute('aria-selected', 'true');
  });

  it('keeps focus on a used tab, and moves it to the heading when the used button has gone', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await openStep(user, 'Step 2: Reflection');
    expect(step('Step 2: Reflection')).toHaveFocus();

    await user.click(button('Make a plan'));
    const heading = await screen.findByRole('heading', { name: 'A plan you can keep' });
    await waitFor(() => expect(heading).toHaveFocus());

    await openStep(user, 'Step 1: Your Year');
    expect(step('Step 1: Your Year')).toHaveFocus();
  });

  it('gives every button on every step an accessible name', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    for (const name of STEPS) {
      await openStep(user, name);
      screen.getAllByRole('button').forEach((item) => expect(item).toHaveAccessibleName());
    }
  });
});

describe('Night garden', () => {
  it('falls back to the flat drawing without WebGL, with a named button for all seven landmarks and the jar', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    expect(screen.getByTestId('garden-2d')).toBeInTheDocument();
    expect(document.querySelector('canvas')).toBeNull();

    const dock = screen.getByRole('group', { name: 'Landmarks' });
    expect(within(dock).getAllByRole('button')).toHaveLength(8);
    for (const area of ['People', 'Mind', 'Body', 'Money', 'Work', 'Joy', 'Growth']) {
      expect(landmark(area)).toHaveAccessibleName(/Mood: .+(thin|moderate|strong) evidence.+Tier [123] of 3/);
      expect(landmark(area)).toHaveAttribute('aria-pressed', 'false');
    }
    expect(within(dock).getByRole('button', { name: 'Secret Jar, 2 locked items' })).toBeVisible();
  });

  it('switches landmark by keyboard and shows its exact quotes', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    landmark('People').focus();
    await user.keyboard('{Enter}');
    const details = screen.getByRole('region', { name: 'Landmark details' });
    expect(within(details).getByRole('heading', { name: 'Central Campfire' })).toBeVisible();
    expect(within(details).getAllByText('Cooked with Papa and laughed a lot.')[0]).toBeVisible();
    expect(within(details).getAllByText(/entry E9/)[0]).toBeVisible();

    await user.click(landmark('Work'));
    expect(landmark('People')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('heading', { name: 'Timber Workshop' })).toBeVisible();
    await user.click(button('Show the whole garden'));
    expect(screen.queryByRole('region', { name: 'Landmark details' })).not.toBeInTheDocument();
  });

  it('clears mist through Ask & Reshape when the user’s own entries back them up', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    expect(landmark('Joy')).toHaveAccessibleName(/misty\. Tier 1 of 3/);
    await user.click(landmark('Joy'));
    await user.click(button('Clear Mist with Jugnu'));
    expect(step('Step 3: Ask & Reshape')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Clear the mist over the Garden Swing' })).toBeVisible();

    await user.type(screen.getByRole('textbox', { name: 'What is wrong or missing?' }), 'I want more Sundays cooking with Papa');
    await user.click(button('Reshape this conclusion'));
    expect(await screen.findByRole('heading', { name: 'The mist has lifted from the Garden Swing' })).toBeVisible();
    await user.click(button('Back to the garden'));
    expect(landmark('Joy')).toHaveAccessibleName(/moderate evidence\. Tier 2 of 3/);
  });

  it('lifts a landmark’s tier when a dare is kept, and leaves the evidence alone', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await user.click(landmark('Money'));
    await user.click(button('Draft my dares'));
    const dare = await screen.findByRole('checkbox', { name: /monthly money check/ });
    expect(screen.getByTestId('zone-tier')).toHaveTextContent('Shedding, Dormant');
    await user.click(dare);
    expect(screen.getByTestId('zone-tier')).toHaveTextContent('Shedding, Sprouting');
    expect(landmark('Money')).toHaveAccessibleName(/thin evidence, misty\. Tier 2 of 3/);
    expect(screen.getByText(/The evidence is unchanged/)).toBeVisible();

    await openStep(user, 'Step 4: Plan');
    const samePlan = screen.getByRole('checkbox', { name: /monthly money check/ });
    expect(samePlan).toBeChecked();
    await user.click(samePlan);
    await openStep(user, 'Step 2: Reflection');
    expect(landmark('Money')).toHaveAccessibleName(/Tier 1 of 3/);
  });

  it('forecasts the year ahead without changing this year', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    const tiers = () => [...document.querySelectorAll('[data-tier]')].map((zone) => Number(zone.getAttribute('data-tier')));
    const thisYear = tiers();
    await user.click(button('Year Ahead (Garden Forecast)'));
    expect(await screen.findByText(/A forecast, not a finding/)).toBeVisible();
    tiers().forEach((tier, index) => expect(tier).toBeGreaterThanOrEqual(thisYear[index] ?? 0));
    expect(tiers()).not.toEqual(thisYear);
    expect(landmark('Work')).toHaveAccessibleName(/Forecast mood: Calm/);
    await user.click(button('This Year (Evidence)'));
    expect(tiers()).toEqual(thisYear);
    expect(landmark('Work')).toHaveAccessibleName(/Mood: Overheating/);
  });

  it('keeps locked words out of the Secret Jar panel, and puts no keepsakes on show beside grief', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await user.click(button('Secret Jar, 2 locked items'));
    expect(screen.getByRole('region', { name: 'Landmark details' })).not.toHaveTextContent(/burnout|bluebird/i);
    await user.click(landmark('People'));
    expect(screen.getByRole('heading', { name: 'Keepsakes' })).toBeVisible();

    await openStep(user, 'Step 1: Your Year');
    await user.type(screen.getByRole('textbox', { name: 'Paste your notes' }), '2026-12-10 The funeral was on Friday.');
    await user.click(button('Add notes'));
    await openStep(user, 'Step 2: Reflection');
    expect(screen.getByText(/Some of your notes hold something heavy/)).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Keepsakes' })).not.toBeInTheDocument();
  });
});

describe('Garden sound', () => {
  const play = () => button('Play garden sounds');
  afterEach(() => vi.unstubAllGlobals());

  it('starts silent, and says so plainly when the browser has no audio', async () => {
    const user = startApp();
    expect(play()).toHaveAttribute('aria-pressed', 'false');
    await user.click(play());
    expect(await screen.findByRole('alert')).toHaveTextContent('could not start the garden sounds');
    expect(play()).toHaveAttribute('aria-pressed', 'false');
  });

  it('plays, pauses, and closes the audio when it leaves the page', async () => {
    const close = vi.fn(() => Promise.resolve());
    const param = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() };
    const node = () => ({
      gain: { ...param }, frequency: { ...param }, Q: { ...param }, playbackRate: { ...param },
      connect: (next: unknown) => next, start: vi.fn(), stop: vi.fn(),
    });
    const created = vi.fn();
    class FakeAudioContext {
      sampleRate = 100;
      currentTime = 0;
      state = 'running';
      destination = {};
      createGain = node;
      createBiquadFilter = node;
      createDynamicsCompressor = node;
      createOscillator = node;
      createBufferSource = node;
      createBuffer = () => ({ getChannelData: () => new Float32Array(400) });
      resume = () => Promise.resolve();
      suspend = () => Promise.resolve();
      close = close;
      constructor() {
        created();
      }
    }
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    expect(created).not.toHaveBeenCalled();
    await user.click(play());
    await waitFor(() => expect(play()).toHaveAttribute('aria-pressed', 'true'));
    await user.click(button('Lo-Fi'));
    expect(button('Lo-Fi')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Campfire')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('slider', { name: 'Garden sound volume' })).toBeVisible();
    await user.click(play());
    expect(play()).toHaveAttribute('aria-pressed', 'false');
    unmount();
    expect(close).toHaveBeenCalledOnce();
  });
});
