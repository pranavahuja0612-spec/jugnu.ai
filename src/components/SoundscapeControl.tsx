import { Flame, Music, Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AmbientAudio, SoundLayer } from '../services/ambientAudio';

const LAYERS: { id: SoundLayer; label: string; icon: typeof Music }[] = [
  { id: 'lofi', label: 'Lo-Fi', icon: Music },
  { id: 'campfire', label: 'Campfire', icon: Flame },
];

interface SoundscapeControlProps {
  audio: AmbientAudio;
  onProblem: (message: string) => void;
}

const BUTTON = 'inline-flex min-h-11 cursor-pointer items-center gap-2 px-3 text-base font-bold';

/** Silent until the user presses play. */
export function SoundscapeControl({ audio, onProblem }: SoundscapeControlProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [layers, setLayers] = useState<Record<SoundLayer, boolean>>({ lofi: true, campfire: true });
  const [volume, setVolume] = useState(50);
  useEffect(() => () => audio.dispose(), [audio]);

  const togglePlay = async () => {
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    const hasStarted = await audio.play();
    setIsPlaying(hasStarted);
    if (!hasStarted) onProblem('This browser could not start the garden sounds. Everything else still works.');
  };
  const toggleLayer = (id: SoundLayer) => {
    audio.setLayer(id, !layers[id]);
    setLayers({ ...layers, [id]: !layers[id] });
  };

  return (
    <div role="group" aria-label="Night Garden Audio" className="flex flex-wrap items-center border-2 border-line bg-surface">
      <button
        type="button"
        aria-pressed={isPlaying}
        aria-label="Play garden sounds"
        onClick={() => void togglePlay()}
        className={`${BUTTON} ${isPlaying ? 'bg-amber text-night' : 'text-cream hover:bg-raised'}`}
      >
        {isPlaying ? <Pause aria-hidden size={18} /> : <Play aria-hidden size={18} />}
        {isPlaying ? 'Pause' : 'Sound'}
      </button>
      {LAYERS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={layers[id]}
          onClick={() => toggleLayer(id)}
          className={`${BUTTON} hover:bg-raised ${layers[id] ? 'text-amber' : 'text-muted line-through'}`}
        >
          <Icon aria-hidden size={18} /> {label}
        </button>
      ))}
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={volume}
        aria-label="Garden sound volume"
        onChange={(event) => {
          const next = Number(event.target.value);
          setVolume(next);
          audio.setVolume(next / 100);
        }}
        className="mx-3 h-11 w-24 cursor-pointer accent-amber"
      />
    </div>
  );
}
