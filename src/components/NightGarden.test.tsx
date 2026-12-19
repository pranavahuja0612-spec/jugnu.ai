// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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

describe('3D garden', () => {
  it('shows the flat garden and the cards first, and loads the 3D code only on request', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Try Rich Year' }));
    expect(await screen.findByTestId('garden-2d')).toBeInTheDocument();
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0);
    expect(load).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Enter the 3D garden' }));
    expect(await screen.findByTestId('garden-3d')).toBeInTheDocument();
    expect(load).toHaveBeenCalledOnce();
  });
});
