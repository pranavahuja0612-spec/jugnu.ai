// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { App } from './App';
import { loadSample } from './data/samples';
import './test/setup';

vi.mock('./services/connections', () => ({
  connectionFor: () => ({
    provider: 'Gemini',
    routes: [{ model: 'test', generate: () => Promise.reject(Object.assign(new Error('off'), { status: 401 })) }],
    entryTokenBudget: 30_000,
  }),
}));

it('never writes entry or note text to browser storage', async () => {
  localStorage.clear();
  sessionStorage.clear();
  // Records every write, so text that is saved and then removed is caught too.
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const user = userEvent.setup();
  const note = 'Walked by the lake with my sister';
  render(<App />);
  await user.click(screen.getByRole('button', { name: 'Try Rich Year' }));
  await screen.findByRole('heading', { level: 2, name: 'What your year shows' });
  await user.click(screen.getByRole('tab', { name: 'Step 1: Your Year' }));

  const [lock] = await screen.findAllByRole('button', { name: /^(?!Unlock|Private).*, entry E\d+$/ });
  if (!lock) throw new Error('There is no entry to lock.');
  await user.click(lock);
  await waitFor(() => expect(screen.getByText(/^Secret Jar: 3$/)).toBeInTheDocument());
  await user.type(screen.getByRole('textbox', { name: 'Paste your notes' }), `2026-11-02 ${note}.`);
  await user.click(screen.getByRole('button', { name: 'Add notes' }));
  expect(await screen.findByText(new RegExp(note))).toBeInTheDocument();

  const saved = JSON.stringify([write.mock.calls, { ...localStorage }, { ...sessionStorage }]);
  for (const text of [note, ...loadSample('rich').map((entry) => entry.text)]) {
    expect(saved).not.toContain(JSON.stringify(text).slice(1, -1));
  }
});
