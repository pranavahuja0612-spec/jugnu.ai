import { useEffect, useRef, useState, type FormEvent } from 'react';
import { FREE_MODELS } from '../config';
import type { ProviderName } from '../types';
import { connectionFor, detectProvider, type Connection } from '../services/connections';
import { Button } from './ui';

interface KeyDialogProps {
  onConnect: (connection: Connection) => void;
  onClose: () => void;
}

const KEY_PAGES: { provider: ProviderName; looksLike: string; url: string }[] = [
  { provider: 'Gemini', looksLike: 'AIza…', url: 'https://aistudio.google.com/apikey' },
  { provider: 'Groq', looksLike: 'gsk_…', url: 'https://console.groq.com/keys' },
  { provider: 'OpenRouter', looksLike: 'sk-or-…', url: 'https://openrouter.ai/settings/keys' },
];

/** Holds a key in memory only and works out which provider it belongs to. */
export function KeyDialog({ onConnect, onClose }: KeyDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState('');
  const trimmed = key.trim();
  const provider = detectProvider(trimmed);
  useEffect(() => dialog.current?.showModal(), []);

  const connectWith = (connection: Connection) => {
    // Closing first lets the browser hand focus back to the button that opened this.
    dialog.current?.close();
    onConnect(connection);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (provider) connectWith(connectionFor(trimmed));
  };

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-labelledby="key-title"
      className="m-auto w-full max-w-xl border-2 border-cream bg-surface p-6 text-cream backdrop:bg-night/80 sm:p-8"
    >
      <form onSubmit={submit} className="space-y-5">
        <h2 id="key-title" className="font-display text-3xl font-extrabold">
          Add a free AI key
        </h2>
        <p className="text-lg">
          Optional. The key stays in this tab’s memory and is gone when you refresh. Connecting starts your review again.
        </p>
        <ul className="space-y-2 text-lg">
          {KEY_PAGES.map(({ provider: name, looksLike, url }) => (
            <li key={name}>
              <a href={url} target="_blank" rel="noreferrer" className="font-bold text-amber underline underline-offset-4">
                Get a free {name} key
              </a>{' '}
              <span className="text-muted">starts with {looksLike}</span>
            </li>
          ))}
        </ul>
        <p className="text-base text-muted">For Gemini, use a project with no billing account linked, so it stays free.</p>
        <label className="block text-lg font-bold">
          API key
          <input
            type="password"
            autoComplete="off"
            aria-describedby="key-status"
            className="mt-2 w-full border-2 border-line bg-night p-4 text-lg"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        <p id="key-status" aria-live="polite" className="text-lg text-muted">
          {provider && `${provider} key found. Free models: ${FREE_MODELS[provider].join(', then ')}.`}
          {!provider && (trimmed ? 'This does not look like a Gemini, Groq, or OpenRouter key.' : 'Jugnu works out the provider for you.')}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" disabled={!provider}>
            Connect
          </Button>
          <Button onClick={() => connectWith(connectionFor())}>Use built-in Gemini</Button>
          <Button onClick={() => dialog.current?.close()}>Cancel</Button>
        </div>
      </form>
    </dialog>
  );
}
