import { RotateCcw, RotateCw, Scan } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { GardenFocus } from '../types';
import { createGardenScene, type GardenFrame, type GardenScene } from '../utils/gardenScene';

interface NightGarden3DProps {
  frame: GardenFrame;
  onFocus: (id: Exclude<GardenFocus, null>) => void;
  /** Called when 3D cannot start or stops working. */
  onFail: () => void;
}

const CONTROL =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 border-line bg-night px-3 text-base font-bold text-cream hover:border-cream';

/** The living 3D garden. Loaded on demand, because Three.js is large. */
export default function NightGarden3D({ frame, onFocus, onFail }: NightGarden3DProps) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<GardenScene | null>(null);
  const handlers = useRef({ onFocus, onFail });
  useEffect(() => {
    handlers.current = { onFocus, onFail };
  }, [onFocus, onFail]);

  useEffect(() => {
    if (!host.current) return;
    try {
      scene.current = createGardenScene(host.current, {
        onPick: (id) => handlers.current.onFocus(id),
        onLost: () => handlers.current.onFail(),
      });
    } catch {
      handlers.current.onFail();
    }
    return () => {
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    scene.current?.update(frame);
  }, [frame]);

  return (
    <div className="relative size-full">
      <div ref={host} role="img" aria-label="Your 3D night garden. Every landmark has a matching button below." className="absolute inset-0" />
      {/* Every drag has a one-press equivalent. */}
      <div role="group" aria-label="Camera" className="absolute right-3 bottom-3 flex gap-2">
        <button type="button" aria-label="Turn left" className={CONTROL} onClick={() => scene.current?.turn(-1)}>
          <RotateCw aria-hidden size={20} />
        </button>
        <button type="button" aria-label="Turn right" className={CONTROL} onClick={() => scene.current?.turn(1)}>
          <RotateCcw aria-hidden size={20} />
        </button>
        <button type="button" className={CONTROL} onClick={() => scene.current?.resetView()}>
          <Scan aria-hidden size={20} /> Reset View
        </button>
      </div>
    </div>
  );
}
