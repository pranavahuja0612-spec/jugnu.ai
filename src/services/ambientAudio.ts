/**
 * The garden's sound, made entirely with the Web Audio API. There are no audio files.
 * Nothing exists until the user presses play, so the page is silent by default.
 */
export type ChimeName = 'mist' | 'firefly' | 'bloom';
export type SoundLayer = 'lofi' | 'campfire';

const BPM = 70;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
/** Chords are queued this far ahead, so a slow tab never leaves a gap. */
const LOOK_AHEAD = 1.6;
const TICK_MS = 300;
const FADE = 0.4;

/** Dm9, G13, Cmaj9, Am9 as MIDI notes, bass first. */
const CHORDS = [
  [38, 53, 57, 60, 64],
  [43, 53, 57, 59, 64],
  [36, 52, 55, 59, 62],
  [45, 52, 55, 60, 64],
] as const;
/** C major pentatonic, so every chime fits every chord. */
const CHIMES: Record<ChimeName, readonly number[]> = {
  mist: [76, 79, 84],
  firefly: [84, 88],
  bloom: [72, 76, 79, 84, 88],
};
const toHertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

interface Rig {
  context: AudioContext;
  master: GainNode;
  layers: Record<SoundLayer, GainNode>;
  chimes: GainNode;
  noise: AudioBuffer;
  nextBar: number;
  bar: number;
  nextPop: number;
  timer: ReturnType<typeof setInterval>;
}

/** Four seconds of brown noise: deep and soft, like a fire across a garden. */
function createNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let level = 0;
  for (let index = 0; index < samples.length; index += 1) {
    level = (level + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    samples[index] = level * 3.5;
  }
  return buffer;
}

function createRig(): Rig {
  const context = new AudioContext();
  const gain = (value: number, to: AudioNode) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const filter = (type: BiquadFilterType, frequency: number, to: AudioNode) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.connect(to);
    return node;
  };
  const limiter = context.createDynamicsCompressor();
  limiter.connect(context.destination);
  const master = gain(0, limiter);
  // A low-pass filter takes the edge off, which is most of the lo-fi sound.
  const layers = { lofi: gain(0, filter('lowpass', 1500, master)), campfire: gain(0, master) };
  const noise = createNoise(context);
  const loop = (to: AudioNode, speed: number) => {
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = speed;
    source.connect(to);
    source.start();
  };
  loop(filter('lowpass', 520, gain(0.5, layers.campfire)), 1);
  // Vinyl warmth: the same noise, sped up and thinned out.
  loop(filter('bandpass', 1200, gain(0.1, layers.lofi)), 2.5);
  return {
    context, master, layers, chimes: gain(0.5, master), noise, bar: 0,
    nextBar: context.currentTime + 0.1, nextPop: context.currentTime + 0.5, timer: 0 as never,
  };
}

/** One soft note: a sine with a second sine bending it, like a struck metal bar. */
function strike(context: AudioContext, to: AudioNode, options: { hertz: number; at: number; length: number; loudness: number; ratio: number; bite: number }) {
  const { hertz, at, length, loudness, ratio, bite } = options;
  const carrier = context.createOscillator();
  const modulator = context.createOscillator();
  const bend = context.createGain();
  const envelope = context.createGain();
  carrier.frequency.value = hertz;
  modulator.frequency.value = hertz * ratio;
  bend.gain.setValueAtTime(hertz * bite, at);
  bend.gain.exponentialRampToValueAtTime(0.01, at + length * 0.4);
  envelope.gain.setValueAtTime(0.0001, at);
  envelope.gain.exponentialRampToValueAtTime(loudness, at + 0.012);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
  modulator.connect(bend).connect(carrier.frequency);
  carrier.connect(envelope).connect(to);
  for (const node of [carrier, modulator]) {
    node.start(at);
    node.stop(at + length + 0.05);
  }
}

/** A short burst of filtered noise: one ember popping. */
function pop({ context, noise, layers }: Rig, at: number) {
  const source = context.createBufferSource();
  const band = context.createBiquadFilter();
  const envelope = context.createGain();
  source.buffer = noise;
  source.playbackRate.value = 3 + Math.random() * 3;
  band.type = 'bandpass';
  band.frequency.value = 1400 + Math.random() * 2600;
  band.Q.value = 2.5;
  envelope.gain.setValueAtTime(0.5 + Math.random() * 1.6, at);
  envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.03 + Math.random() * 0.07);
  source.connect(band).connect(envelope).connect(layers.campfire);
  source.start(at, Math.random() * 3);
  source.stop(at + 0.15);
}

function queueAhead(rig: Rig) {
  const { context, layers } = rig;
  const until = context.currentTime + LOOK_AHEAD;
  // After a pause, start again from now and skip whatever was missed.
  rig.nextBar = Math.max(rig.nextBar, context.currentTime);
  rig.nextPop = Math.max(rig.nextPop, context.currentTime);
  while (rig.nextBar < until) {
    const [bass = 36, ...notes] = CHORDS[rig.bar % CHORDS.length] ?? CHORDS[0];
    for (const beat of [0, 2.5]) {
      strike(context, layers.lofi, { hertz: toHertz(bass), at: rig.nextBar + beat * BEAT, length: BEAT * 2.2, loudness: 0.2, ratio: 1, bite: 0.4 });
    }
    notes.forEach((note, index) => {
      // A slight strum, and a quieter answer later in the bar.
      strike(context, layers.lofi, { hertz: toHertz(note), at: rig.nextBar + index * 0.028, length: BAR * 0.95, loudness: 0.1, ratio: 1, bite: 0.9 });
      if (index % 2) strike(context, layers.lofi, { hertz: toHertz(note + 12), at: rig.nextBar + (2.5 + index * 0.25) * BEAT, length: BEAT * 1.6, loudness: 0.035, ratio: 2, bite: 0.6 });
    });
    rig.nextBar += BAR;
    rig.bar += 1;
  }
  while (rig.nextPop < until) {
    pop(rig, rig.nextPop);
    rig.nextPop += 0.08 + Math.random() ** 2 * 1.1;
  }
}

export interface AmbientAudio {
  /** Resolves to false if this browser cannot play sound. */
  play: () => Promise<boolean>;
  pause: () => void;
  setLayer: (layer: SoundLayer, isOn: boolean) => void;
  setVolume: (volume: number) => void;
  /** Rings only while the soundscape is playing. */
  chime: (name: ChimeName) => void;
  dispose: () => void;
}

export function createAmbientAudio(): AmbientAudio {
  let rig: Rig | null = null;
  let isPlaying = false;
  let volume = 0.5;
  const isOn: Record<SoundLayer, boolean> = { lofi: true, campfire: true };

  const fade = (node: GainNode, value: number) => rig && node.gain.setTargetAtTime(value, rig.context.currentTime, FADE / 3);
  /** Goes quiet with the tab, so nothing plays or runs in the background. */
  const onVisibility = () => {
    if (!rig || !isPlaying) return;
    void (document.hidden ? rig.context.suspend() : rig.context.resume());
  };

  return {
    async play() {
      if (typeof AudioContext === 'undefined') return false;
      try {
        if (!rig) {
          const created = createRig();
          created.timer = setInterval(() => isPlaying && created.context.state === 'running' && queueAhead(created), TICK_MS);
          rig = created;
          document.addEventListener('visibilitychange', onVisibility);
        }
        isPlaying = true;
        await rig.context.resume();
        // Paused or closed again while the browser was starting the sound.
        if (!rig || !isPlaying) return false;
        fade(rig.master, volume);
        fade(rig.layers.lofi, isOn.lofi ? 1 : 0);
        fade(rig.layers.campfire, isOn.campfire ? 1 : 0);
        queueAhead(rig);
        return true;
      } catch {
        isPlaying = false;
        return false;
      }
    },
    pause() {
      isPlaying = false;
      if (rig) void rig.context.suspend();
    },
    setLayer(layer, next) {
      isOn[layer] = next;
      if (rig) fade(rig.layers[layer], next ? 1 : 0);
    },
    setVolume(next) {
      volume = Math.min(1, Math.max(0, next));
      if (rig) fade(rig.master, volume);
    },
    chime(name) {
      if (!rig || !isPlaying) return;
      const { context, chimes } = rig;
      CHIMES[name].forEach((note, index) =>
        strike(context, chimes, { hertz: toHertz(note), at: context.currentTime + 0.02 + index * 0.11, length: 1.9, loudness: 0.16, ratio: 3.5, bite: 0.5 }),
      );
    },
    dispose() {
      isPlaying = false;
      document.removeEventListener('visibilitychange', onVisibility);
      if (!rig) return;
      clearInterval(rig.timer);
      void rig.context.close();
      rig = null;
    },
  };
}
