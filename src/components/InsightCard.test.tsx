// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { App } from '../App';
import '../test/setup';
import type * as Ui from './ui';

/** Counts draws of the quote list, which an insight card draws every time it renders. */
const drawQuotes = vi.hoisted(() => vi.fn());
vi.mock('./ui', async (importOriginal) => {
  const actual = await importOriginal<typeof Ui>();
  return {
    ...actual,
    EvidenceList: (props: Parameters<typeof actual.EvidenceList>[0]) => {
      drawQuotes();
      return actual.EvidenceList(props);
    },
  };
});
vi.mock('../services/connections', () => ({
  connectionFor: () => ({
    provider: 'Gemini',
    routes: [{ model: 'test', generate: () => Promise.reject(Object.assign(new Error('off'), { status: 401 })) }],
    entryTokenBudget: 30_000,
  }),
}));

it('does not draw an insight card again when something unrelated changes', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Try Thin Evidence' }));
  await user.click(await screen.findByRole('button', { name: 'Evidence List' }));
  expect(screen.getAllByRole('article').length).toBeGreaterThan(0);

  // The same shared state, but nothing a card shows.
  drawQuotes.mockClear();
  await user.click(screen.getByRole('button', { name: 'Play garden sounds' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Dismiss message' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(drawQuotes).not.toHaveBeenCalled();

  // Proof that the counter works: a change to a card does draw it.
  const [lock] = screen.getAllByRole('button', { name: /^Mark private: / });
  if (lock) await user.click(lock);
  expect(drawQuotes).toHaveBeenCalled();
});
