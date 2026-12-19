import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button } from './ui';

interface KeyDialogProps {
  hasKey: boolean;
  onSave: (key: string) => void;
  onClose: () => void;
}

/** Holds a Gemini key in memory only. Nothing is written to storage. */
export function KeyDialog({ hasKey, onSave, onClose }: KeyDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState('');
  useEffect(() => dialog.current?.showModal(), []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (key.trim()) onSave(key.trim());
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
          Use your own Gemini key
        </h2>
        <p className="text-lg">
          Your key stays in this tab’s memory and is gone when you refresh. It is sent only to Google. Connecting starts your
          review again.
        </p>
        <label className="block text-lg font-bold">
          Gemini API key
          <input
            type="password"
            autoComplete="off"
            className="mt-2 w-full border-2 border-line bg-night p-4 text-lg"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" variant="primary" disabled={!key.trim()}>
            Connect
          </Button>
          {hasKey && <Button onClick={() => onSave('')}>Forget my key</Button>}
          <Button onClick={() => dialog.current?.close()}>Cancel</Button>
        </div>
      </form>
    </dialog>
  );
}
