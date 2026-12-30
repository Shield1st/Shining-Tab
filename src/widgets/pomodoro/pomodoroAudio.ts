import type { PomodoroAmbientSound, PomodoroPhase } from '../../store/migrations';

export type ActiveAmbientSound = Exclude<PomodoroAmbientSound, 'off'>;

export const AMBIENT_SOUND_OPTIONS: readonly { id: PomodoroAmbientSound; name: string }[] = [
  { id: 'off', name: '关闭' },
  { id: 'white', name: '白噪音' },
  { id: 'rain', name: '细雨' },
  { id: 'warm', name: '暖风' },
];

type AudioContextConstructor = typeof AudioContext;

interface GlobalWithWebkitAudio {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
}

const CHIME_MAX_GAIN = 0.22;
const AMBIENT_GAIN_SCALE: Record<ActiveAmbientSound, number> = {
  white: 0.08,
  rain: 0.14,
  warm: 0.18,
};
const AMBIENT_FADE_IN_SEC = 0.35;
const AMBIENT_FADE_OUT_SEC = 0.25;
const AMBIENT_VOLUME_RAMP_SEC = 0.15;
const AMBIENT_BUFFER_DURATION_SEC = 2;

let sharedContext: AudioContext | null = null;

function getAudioContextCtor(): AudioContextConstructor | null {
  try {
    const scope = globalThis as GlobalWithWebkitAudio;
    return scope.AudioContext ?? scope.webkitAudioContext ?? null;
  } catch {
    return null;
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  try {
    if (sharedContext && sharedContext.state !== 'closed') {
      return sharedContext;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    sharedContext = new Ctor();
    return sharedContext;
  } catch {
    return null;
  }
}

function normalizeVolume(volume: number): number {
  if (typeof volume !== 'number' || !Number.isFinite(volume)) return 0.5;
  return Math.min(100, Math.max(0, volume)) / 100;
}

/**
 * Unlocks or resumes the shared Web Audio context during a user gesture.
 * Fails silently when Web Audio is unavailable or blocked by autoplay policy.
 */
export function unlockPomodoroAudio(): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Synthesizes a soft two-note harmonic sine bell for Pomodoro phase transitions.
 * Focus completion plays a calm ascending third (C5 -> E5); break completion plays a brighter fifth (D5 -> A5).
 */
export function playPomodoroChime(phase: PomodoroPhase, volume: number): boolean {
  const level = normalizeVolume(volume);
  if (level <= 0) return false;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes: readonly [number, number][] =
      phase === 'focus'
        ? [
            [523.25, 0], // C5
            [659.25, 0.22], // E5
          ]
        : [
            [587.33, 0], // D5
            [880.0, 0.2], // A5
          ];

    const peakGain = Math.max(0.001, level * CHIME_MAX_GAIN);

    for (const [freq, offset] of notes) {
      const startAt = now + offset;
      const stopAt = startAt + 0.85;

      const fundamental = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const fundamentalGain = ctx.createGain();
      const overtoneGain = ctx.createGain();

      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(freq, startAt);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(freq * 2, startAt);

      fundamentalGain.gain.setValueAtTime(0.0001, startAt);
      fundamentalGain.gain.linearRampToValueAtTime(peakGain, startAt + 0.018);
      fundamentalGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      overtoneGain.gain.setValueAtTime(0.0001, startAt);
      overtoneGain.gain.linearRampToValueAtTime(peakGain * 0.24, startAt + 0.015);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.52);

      fundamental.connect(fundamentalGain);
      fundamentalGain.connect(ctx.destination);

      overtone.connect(overtoneGain);
      overtoneGain.connect(ctx.destination);

      fundamental.onended = () => {
        try {
          fundamental.disconnect();
          fundamentalGain.disconnect();
        } catch {
          // Ignore disconnect errors on torn-down contexts.
        }
      };

      overtone.onended = () => {
        try {
          overtone.disconnect();
          overtoneGain.disconnect();
        } catch {
          // Ignore disconnect errors on torn-down contexts.
        }
      };

      fundamental.start(startAt);
      fundamental.stop(stopAt + 0.02);

      overtone.start(startAt);
      overtone.stop(startAt + 0.55);
    }

    return true;
  } catch {
    return false;
  }
}

function createNoiseBuffer(ctx: AudioContext, sound: ActiveAmbientSound): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * AMBIENT_BUFFER_DURATION_SEC));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);

  if (sound === 'white') {
    for (let i = 0; i < length; i += 1) {
      channel[i] = (Math.random() * 2 - 1) * 0.35;
    }
    return buffer;
  }

  if (sound === 'rain') {
    let prev = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      const droplet = Math.random() < 0.0025 ? (Math.random() * 2 - 1) * 0.9 : 0;
      prev = prev * 0.55 + white * 0.45;
      channel[i] = Math.max(-1, Math.min(1, (prev + droplet) * 0.45));
    }
    return buffer;
  }

  // 'warm': Brownian-like low-frequency wind texture
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.03 * white) / 1.03;
    channel[i] = Math.max(-1, Math.min(1, last * 2.4));
  }
  return buffer;
}

function configureAmbientFilter(filter: BiquadFilterNode, sound: ActiveAmbientSound, now: number): void {
  if (sound === 'white') {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4200, now);
    filter.Q.setValueAtTime(0.7, now);
  } else if (sound === 'rain') {
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1150, now);
    filter.Q.setValueAtTime(0.65, now);
  } else {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.Q.setValueAtTime(0.85, now);
  }
}

class PomodoroAmbientController {
  private activeSound: ActiveAmbientSound | null = null;
  private source: AudioBufferSourceNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private gainNode: GainNode | null = null;
  private stopTimer: ReturnType<typeof setTimeout> | null = null;

  private clearStopTimer(): void {
    if (this.stopTimer !== null) {
      clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
  }

  private disposeNodes(): void {
    this.clearStopTimer();
    const { source, filter, gainNode } = this;
    this.activeSound = null;
    this.source = null;
    this.filter = null;
    this.gainNode = null;

    try {
      source?.stop();
    } catch {
      // Source may already be stopped.
    }
    try {
      source?.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    try {
      filter?.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
    try {
      gainNode?.disconnect();
    } catch {
      // Ignore disconnect errors.
    }
  }

  sync(sound: PomodoroAmbientSound, volume: number): boolean {
    const level = normalizeVolume(volume);
    if (sound === 'off' || level <= 0) {
      this.stop(false);
      return false;
    }

    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const targetGain = Math.max(0.0001, level * AMBIENT_GAIN_SCALE[sound]);

      if (this.activeSound === sound && this.source && this.gainNode) {
        this.clearStopTimer();
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(Math.max(0.0001, this.gainNode.gain.value), now);
        this.gainNode.gain.linearRampToValueAtTime(targetGain, now + AMBIENT_VOLUME_RAMP_SEC);
        return true;
      }

      // Replace any previous ambient graph cleanly before starting the new soundscape.
      this.disposeNodes();

      const source = ctx.createBufferSource();
      source.buffer = createNoiseBuffer(ctx, sound);
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      configureAmbientFilter(filter, sound, now);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(targetGain, now + AMBIENT_FADE_IN_SEC);

      source.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start(now);

      this.activeSound = sound;
      this.source = source;
      this.filter = filter;
      this.gainNode = gainNode;
      return true;
    } catch {
      this.disposeNodes();
      return false;
    }
  }

  stop(immediate = false): void {
    if (!this.source && !this.gainNode) {
      this.clearStopTimer();
      this.activeSound = null;
      return;
    }

    if (immediate) {
      this.disposeNodes();
      return;
    }

    const ctx = sharedContext;
    if (!ctx || ctx.state === 'closed' || !this.gainNode) {
      this.disposeNodes();
      return;
    }

    try {
      this.clearStopTimer();
      const now = ctx.currentTime;
      this.gainNode.gain.cancelScheduledValues(now);
      this.gainNode.gain.setValueAtTime(Math.max(0.0001, this.gainNode.gain.value), now);
      this.gainNode.gain.linearRampToValueAtTime(0.0001, now + AMBIENT_FADE_OUT_SEC);
      this.stopTimer = setTimeout(() => {
        this.disposeNodes();
      }, Math.ceil(AMBIENT_FADE_OUT_SEC * 1000) + 30);
    } catch {
      this.disposeNodes();
    }
  }

  getActiveSound(): ActiveAmbientSound | null {
    return this.activeSound;
  }
}

const ambientController = new PomodoroAmbientController();

export function syncAmbientSound(sound: PomodoroAmbientSound, volume: number): boolean {
  return ambientController.sync(sound, volume);
}

export function stopAmbientSound(immediate = false): void {
  ambientController.stop(immediate);
}

export function getActiveAmbientSound(): ActiveAmbientSound | null {
  return ambientController.getActiveSound();
}

/** Resets singleton Web Audio state between unit tests. */
export function resetPomodoroAudioForTests(): void {
  ambientController.stop(true);
  if (sharedContext) {
    try {
      void sharedContext.close?.();
    } catch {
      // Ignore close errors in mock contexts.
    }
    sharedContext = null;
  }
}
