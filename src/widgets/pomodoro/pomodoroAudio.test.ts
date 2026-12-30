import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getActiveAmbientSound,
  playPomodoroChime,
  resetPomodoroAudioForTests,
  stopAmbientSound,
  syncAmbientSound,
  unlockPomodoroAudio,
} from './pomodoroAudio';

interface MockAudioParam {
  value: number;
  setValueAtTime: ReturnType<typeof vi.fn>;
  linearRampToValueAtTime: ReturnType<typeof vi.fn>;
  exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  cancelScheduledValues: ReturnType<typeof vi.fn>;
}

function createAudioParam(initial = 0): MockAudioParam {
  const param: MockAudioParam = {
    value: initial,
    setValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    cancelScheduledValues: vi.fn(),
  };
  return param;
}

class MockAudioContext {
  state: AudioContextState = 'running';
  currentTime = 1;
  sampleRate = 8000;
  destination = {};

  oscillators: Array<{
    type: OscillatorType;
    frequency: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    onended: (() => void) | null;
  }> = [];

  gains: Array<{
    gain: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  filters: Array<{
    type: BiquadFilterType;
    frequency: MockAudioParam;
    Q: MockAudioParam;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];

  sources: Array<{
    buffer: AudioBuffer | null;
    loop: boolean;
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];

  resume = vi.fn(async () => {
    this.state = 'running';
  });

  close = vi.fn(async () => {
    this.state = 'closed';
  });

  createOscillator = vi.fn(() => {
    const osc = {
      type: 'sine' as OscillatorType,
      frequency: createAudioParam(440),
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null as (() => void) | null,
    };
    this.oscillators.push(osc);
    return osc;
  });

  createGain = vi.fn(() => {
    const node = {
      gain: createAudioParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.gains.push(node);
    return node;
  });

  createBiquadFilter = vi.fn(() => {
    const node = {
      type: 'lowpass' as BiquadFilterType,
      frequency: createAudioParam(1000),
      Q: createAudioParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.filters.push(node);
    return node;
  });

  createBuffer = vi.fn((_channels: number, length: number, sampleRate: number) => {
    const data = new Float32Array(length);
    return {
      length,
      sampleRate,
      numberOfChannels: 1,
      duration: length / sampleRate,
      getChannelData: () => data,
    } as unknown as AudioBuffer;
  });

  createBufferSource = vi.fn(() => {
    const src = {
      buffer: null as AudioBuffer | null,
      loop: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.sources.push(src);
    return src;
  });
}

describe('pomodoroAudio', () => {
  const originalAudioContext = globalThis.AudioContext;
  let mockCtx: MockAudioContext | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    resetPomodoroAudioForTests();
    mockCtx = null;
  });

  afterEach(() => {
    resetPomodoroAudioForTests();
    vi.useRealTimers();
    if (originalAudioContext === undefined) {
      delete (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    } else {
      globalThis.AudioContext = originalAudioContext;
    }
  });

  function installMockAudioContext(initialState: AudioContextState = 'running') {
    const recordInstance = (instance: MockAudioContext) => {
      mockCtx = instance;
    };
    class TestAudioContext extends MockAudioContext {
      constructor() {
        super();
        this.state = initialState;
        recordInstance(this);
      }
    }
    globalThis.AudioContext = TestAudioContext as unknown as typeof AudioContext;
  }

  it('degrades gracefully without throwing when AudioContext is unavailable', () => {
    delete (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    expect(unlockPomodoroAudio()).toBe(false);
    expect(playPomodoroChime('focus', 60)).toBe(false);
    expect(syncAmbientSound('rain', 60)).toBe(false);
    expect(() => stopAmbientSound(true)).not.toThrow();
    expect(getActiveAmbientSound()).toBeNull();
  });

  it('resumes a suspended AudioContext on unlockPomodoroAudio', () => {
    installMockAudioContext('suspended');
    expect(unlockPomodoroAudio()).toBe(true);
    expect(mockCtx).not.toBeNull();
    expect(mockCtx!.resume).toHaveBeenCalledTimes(1);
  });

  it('plays distinct harmonic intervals for focus completion vs break completion and skips zero volume', () => {
    installMockAudioContext();

    expect(playPomodoroChime('focus', 0)).toBe(false);
    expect(mockCtx).toBeNull();

    expect(playPomodoroChime('focus', 50)).toBe(true);
    expect(mockCtx).not.toBeNull();
    const focusFreqs = mockCtx!.oscillators.map((osc) => osc.frequency.setValueAtTime.mock.calls[0][0]);
    expect(focusFreqs).toEqual([523.25, 1046.5, 659.25, 1318.5]);

    mockCtx!.oscillators.length = 0;
    expect(playPomodoroChime('shortBreak', 80)).toBe(true);
    const breakFreqs = mockCtx!.oscillators.map((osc) => osc.frequency.setValueAtTime.mock.calls[0][0]);
    expect(breakFreqs).toEqual([587.33, 1174.66, 880, 1760]);
  });

  it('starts, updates volume, switches soundscapes, and cleanly disposes ambient nodes on stop', () => {
    installMockAudioContext();

    // Start rain soundscape
    expect(syncAmbientSound('rain', 50)).toBe(true);
    expect(getActiveAmbientSound()).toBe('rain');
    expect(mockCtx!.sources).toHaveLength(1);
    expect(mockCtx!.sources[0].loop).toBe(true);
    expect(mockCtx!.sources[0].start).toHaveBeenCalledTimes(1);
    expect(mockCtx!.filters[0].type).toBe('bandpass');

    // Updating volume for same soundscape ramps gain without recreating source
    expect(syncAmbientSound('rain', 80)).toBe(true);
    expect(mockCtx!.sources).toHaveLength(1);
    expect(mockCtx!.gains[0].gain.linearRampToValueAtTime).toHaveBeenCalledTimes(2);

    // Switching to warm wind disposes previous source and configures lowpass filter
    expect(syncAmbientSound('warm', 80)).toBe(true);
    expect(getActiveAmbientSound()).toBe('warm');
    expect(mockCtx!.sources[0].stop).toHaveBeenCalledTimes(1);
    expect(mockCtx!.sources[0].disconnect).toHaveBeenCalledTimes(1);
    expect(mockCtx!.sources).toHaveLength(2);
    expect(mockCtx!.filters[1].type).toBe('lowpass');

    // Soft stop fades out and disposes after fade timer
    expect(syncAmbientSound('off', 80)).toBe(false);
    expect(mockCtx!.sources[1].stop).not.toHaveBeenCalled();
    vi.advanceTimersByTime(350);
    expect(mockCtx!.sources[1].stop).toHaveBeenCalledTimes(1);
    expect(mockCtx!.sources[1].disconnect).toHaveBeenCalledTimes(1);
    expect(getActiveAmbientSound()).toBeNull();

    // Immediate stop disposes synchronously
    expect(syncAmbientSound('white', 40)).toBe(true);
    expect(getActiveAmbientSound()).toBe('white');
    stopAmbientSound(true);
    expect(mockCtx!.sources[2].stop).toHaveBeenCalledTimes(1);
    expect(getActiveAmbientSound()).toBeNull();
  });
});
