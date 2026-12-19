// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { App } from '../App';
import '../test/setup';

/** Counts downloads of the 3D code, standing in for Three.js. */
const load = vi.hoisted(() => vi.fn());
vi.mock('./NightGarden3D', () => {
  load();
  return { default: () => <div data-testid="garden-3d" /> };
});
vi.mock('../utils/webgl', () => ({ canUseWebGL: () => true }));
vi.mock('../services/connections', () => ({
  connectionFor: () => ({
    provider: 'Gemini',
    routes: [{ model: 'test', generate: () => Promise.reject(Object.assign(new Error('off'), { status: 401 })) }],
    entryTokenBudget: 30_000,
  }),
}));

it('shows the landing garden and guide without loading the 3D code, then opens Reflection on the 3D garden', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByTestId('misty-garden')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'How Jugnu works' })).toBeVisible();
  expect(load).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Try Rich Year' }));
  expect(await screen.findByTestId('garden-3d')).toBeInTheDocument();
  expect(load).toHaveBeenCalledOnce();
});
