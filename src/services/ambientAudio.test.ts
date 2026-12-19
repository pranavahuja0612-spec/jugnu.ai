// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAmbientAudio } from './ambientAudio';

interface FakeAudioInstance {
  oscillators: unknown[];
  resume: ReturnType<typeof vi.fn>;
  suspend: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
}

function installFakeAudioContext() {
  const instances: FakeAudioInstance[] = [];
  const connect = vi.fn((target: unknown) => target);

  class FakeAudioContext {
    currentTime = 0;
    sampleRate = 100;
    state = 'running';
    destination = {};
    oscillators: unknown[] = [];

    resume = vi.fn().mockResolvedValue(undefined);
    suspend = vi.fn().mockResolvedValue(undefined);
    close = vi.fn().mockResolvedValue(undefined);

    constructor() {
      instances.push(this);
    }

    createGain() {
      return {
        gain: {
          value: 0,
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          setTargetAtTime: vi.fn(),
        },
        connect,
      };
    }

    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 0 },
        Q: { value: 0 },
        connect,
      };
    }

    createDynamicsCompressor() {
      return { connect };
    }

    createBuffer(_channels: number, length: number) {
      return { getChannelData: () => new Float32Array(length) };
    }

    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        playbackRate: { value: 1 },
        connect,
        start: vi.fn(),
        stop: vi.fn(),
      };
    }

    createOscillator() {
      const osc = {
        frequency: { value: 0 },
        connect,
        start: vi.fn(),
        stop: vi.fn(),
      };
      this.oscillators.push(osc);
      return osc;
    }
  }

  vi.stubGlobal('AudioContext', FakeAudioContext);
  return instances;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('createAmbientAudio', () => {
  it('returns false and does not throw when AudioContext is unavailable', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const audio = createAmbientAudio();

    await expect(audio.play()).resolves.toBe(false);
    expect(() => {
      audio.chime('bloom');
      audio.pause();
      audio.setLayer('lofi', false);
      audio.setVolume(0.3);
      audio.dispose();
    }).not.toThrow();
  });

  it('creates AudioContext lazily, chimes only while playing, and recreates after dispose', async () => {
    vi.useFakeTimers();
    const instances = installFakeAudioContext();
    const audio = createAmbientAudio();

    expect(instances).toHaveLength(0);
    audio.chime('mist');
    expect(instances).toHaveLength(0);

    await expect(audio.play()).resolves.toBe(true);
    expect(instances).toHaveLength(1);
    const first = instances[0]!;

    const beforeChime = first.oscillators.length;
    audio.chime('firefly');
    expect(first.oscillators.length).toBeGreaterThan(beforeChime);

    audio.pause();
    expect(first.suspend).toHaveBeenCalledTimes(1);
    const afterPause = first.oscillators.length;
    audio.chime('bloom');
    expect(first.oscillators.length).toBe(afterPause);

    audio.dispose();
    audio.dispose();
    expect(first.close).toHaveBeenCalledTimes(1);

    await expect(audio.play()).resolves.toBe(true);
    expect(instances).toHaveLength(2);

    audio.dispose();
  });
});
