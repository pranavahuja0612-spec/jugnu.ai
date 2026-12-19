// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { STARTER_QUESTIONS } from './data/demoResults';
import type { Connection } from './services/connections';
import './test/setup';

const refuse = () => Promise.reject(Object.assign(new Error('off'), { status: 401 }));
/** Stands in for the model. By default every call is refused, so the app uses its labelled demo results. */
const model = vi.hoisted(() => ({ generate: (): Promise<string> => Promise.reject(new Error('not set')) }));
vi.mock('./services/connections', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/connections')>()),
  connectionFor: (): Connection => ({
    provider: 'Gemini',
    routes: [{ model: 'test', generate: () => model.generate() }],
    entryTokenBudget: 30_000,
  }),
}));

vi.setConfig({ testTimeout: 30_000 });

const consoleError = vi.spyOn(console, 'error');
const rejected = vi.fn();
beforeEach(() => {
  model.generate = refuse;
  consoleError.mockClear();
  rejected.mockClear();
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
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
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
    await user.click(button('Mark private: In July, you cut instead of adding'));
    answer(JSON.stringify({ insights: [], admissions: [] }));
    expect(await screen.findByText(/your version was kept/)).toBeVisible();
    expect(button('Unlock: In July, you cut instead of adding')).toBeVisible();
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

    await openStep(user, 'Step 2: Reflection');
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

    await openStep(user, 'Step 2: Reflection');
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

    await openStep(user, 'Step 5: Story');
    expect(button('Copy')).toBeDisabled();
    await refreshStory(user);
    expect(screen.getByRole('article')).toHaveTextContent(note);
    expect(screen.getByRole('article')).not.toHaveTextContent('Ten shops, mostly by word of mouth');
  });
});

describe('Thin evidence', () => {
  it('admits what the entries cannot show and rates every insight as thin', async () => {
    const user = startApp();
    await openSample(user, 'Try Thin Evidence');
    await openStep(user, 'Step 2: Reflection');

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
  it('shows all six plants, filters insights and entries for Work, and restores the full reflection', async () => {
    const user = startApp();
    await openSample(user, 'Try Rich Year');
    await openStep(user, 'Step 2: Reflection');

    const totalCards = screen.getAllByRole('article').length;
    expect(totalCards).toBe(8);

    const garden = screen.getByRole('region', { name: 'Your night garden' });
    const plantGroup = within(garden).getByRole('group', { name: 'Life areas in your night garden' });
    const plants = within(plantGroup).getAllByRole('button');
    expect(plants).toHaveLength(6);
    plants.forEach((plant) => expect(plant).toHaveAccessibleName());
    for (const area of ['People', 'Work', 'Rest', 'Money', 'Joy', 'Growth']) {
      expect(within(plantGroup).getByRole('button', { name: new RegExp(`^${area}:`) })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    }

    const workPlant = within(plantGroup).getByRole('button', { name: /^Work:/ });
    await user.click(workPlant);
    expect(workPlant).toHaveAttribute('aria-pressed', 'true');

    const workCards = screen.getAllByRole('article');
    expect(workCards).toHaveLength(2);
    workCards.forEach((card) => expect(card).toHaveTextContent('Life area: Work'));
    expect(screen.getByText(/8 insights from 27 entries/)).toBeVisible();

    expect(within(garden).getByRole('heading', { level: 4, name: 'Work: 17 entries' })).toBeVisible();
    const workList = within(garden).getByRole('list');
    expect(within(workList).getAllByRole('listitem')).toHaveLength(6);
    expect(within(garden).getByText('And 11 more in Your Year.')).toBeVisible();

    await user.click(button('Show the whole garden'));
    expect(workPlant).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByRole('article')).toHaveLength(totalCards);
    expect(within(garden).queryByRole('list')).not.toBeInTheDocument();
  });
});
