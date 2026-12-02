export type SoundChannelId =
  | 'rain'
  | 'fire'
  | 'ocean'
  | 'wind'
  | 'cafe'
  | 'pink';

export interface SoundChannelInfo {
  id: SoundChannelId;
  name: string;
  subtitle: string;
  icon: string;
  color: string;
}

export const SOUND_CHANNELS: SoundChannelInfo[] = [
  {
    id: 'rain',
    name: '檐下细雨',
    subtitle: '轻柔雨声滴答',
    icon: 'mdi:weather-rainy',
    color: '#479BE0'
  },
  {
    id: 'fire',
    name: '冬夜壁炉',
    subtitle: '暖意木柴轻响',
    icon: 'mdi:fire',
    color: '#E38B35'
  },
  {
    id: 'ocean',
    name: '海浪潮汐',
    subtitle: '舒缓节律拍岸',
    icon: 'mdi:waves',
    color: '#3EA895'
  },
  {
    id: 'wind',
    name: '林间微风',
    subtitle: '沙沙树叶低语',
    icon: 'mdi:weather-windy',
    color: '#55A630'
  },
  {
    id: 'cafe',
    name: '午后书屋',
    subtitle: '温柔空间底噪',
    icon: 'mdi:coffee-outline',
    color: '#9B72CF'
  },
  {
    id: 'pink',
    name: '柔润粉噪',
    subtitle: '屏蔽外界干扰',
    icon: 'mdi:waveform',
    color: '#E06C94'
  }
];

interface RunningTrack {
  gain: GainNode;
  stop: () => void;
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private tracks = new Map<SoundChannelId, RunningTrack>();
  private volumes: Record<SoundChannelId, number> = {
    rain: 0.55,
    fire: 0,
    ocean: 0,
    wind: 0,
    cafe: 0,
    pink: 0
  };
  private masterVolume = 0.75;
  private playing = false;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    type: 'white' | 'pink' | 'brown',
    seconds = 6
  ): AudioBuffer {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } else if (type === 'pink') {
        let b0 = 0,
          b1 = 0,
          b2 = 0,
          b3 = 0,
          b4 = 0,
          b5 = 0,
          b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.969 * b2 + white * 0.153852;
          b3 = 0.8665 * b3 + white * 0.3104856;
          b4 = 0.55 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.016898;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.09;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = data[i];
          data[i] *= 2.8;
        }
      }
    }
    return buffer;
  }

  private buildTrack(id: SoundChannelId): RunningTrack {
    const ctx = this.ensureContext();
    const outGain = ctx.createGain();
    outGain.gain.value = this.volumes[id];
    outGain.connect(this.masterGain!);

    const cleanups: (() => void)[] = [];

    if (id === 'rain') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink', 6);
      src.loop = true;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 380;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3400;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(outGain);
      src.start();
      cleanups.push(() => {
        try {
          src.stop();
        } catch {}
      });
    } else if (id === 'fire') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 6);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;

      src.connect(lp);
      lp.connect(outGain);
      src.start();

      // 柔和柴火微噼啪声
      const crackleTimer = window.setInterval(() => {
        if (!this.playing || this.volumes.fire <= 0.01 || !this.ctx) return;
        if (Math.random() > 0.45) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1800 + Math.random() * 2400;
        osc.type = 'triangle';
        osc.frequency.value = 900 + Math.random() * 1400;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.045, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
        osc.connect(bp);
        bp.connect(g);
        g.connect(outGain);
        osc.start(now);
        osc.stop(now + 0.03);
      }, 260);

      cleanups.push(() => {
        window.clearInterval(crackleTimer);
        try {
          src.stop();
        } catch {}
      });
    } else if (id === 'ocean') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 8);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 780;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.55;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11; // ~9 秒一个柔和浪涌周期
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.35;

      lfo.connect(lfoDepth);
      lfoDepth.connect(waveGain.gain);

      src.connect(lp);
      lp.connect(waveGain);
      waveGain.connect(outGain);
      src.start();
      lfo.start();

      cleanups.push(() => {
        try {
          src.stop();
          lfo.stop();
        } catch {}
      });
    } else if (id === 'wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink', 7);
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 520;
      bp.Q.value = 1.8;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.16;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 240;

      lfo.connect(lfoDepth);
      lfoDepth.connect(bp.frequency);

      src.connect(bp);
      bp.connect(outGain);
      src.start();
      lfo.start();

      cleanups.push(() => {
        try {
          src.stop();
          lfo.stop();
        } catch {}
      });
    } else if (id === 'cafe') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 7);
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      bp.Q.value = 0.7;

      const warmGain = ctx.createGain();
      warmGain.gain.value = 0.85;

      src.connect(bp);
      bp.connect(warmGain);
      warmGain.connect(outGain);
      src.start();

      cleanups.push(() => {
        try {
          src.stop();
        } catch {}
      });
    } else {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink', 6);
      src.loop = true;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2200;

      src.connect(lp);
      lp.connect(outGain);
      src.start();
      cleanups.push(() => {
        try {
          src.stop();
        } catch {}
      });
    }

    return {
      gain: outGain,
      stop: () => {
        cleanups.forEach((fn) => fn());
        try {
          outGain.disconnect();
        } catch {}
      }
    };
  }

  public setPlaying(play: boolean): void {
    this.playing = play;
    if (play) {
      this.ensureContext();
      (Object.keys(this.volumes) as SoundChannelId[]).forEach((id) => {
        if (this.volumes[id] > 0.01 && !this.tracks.has(id)) {
          this.tracks.set(id, this.buildTrack(id));
        }
      });
    } else {
      this.tracks.forEach((track) => track.stop());
      this.tracks.clear();
    }
  }

  public setChannelVolume(id: SoundChannelId, value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.volumes[id] = clamped;
    if (!this.playing) return;

    const existing = this.tracks.get(id);
    if (clamped <= 0.01) {
      if (existing) {
        existing.stop();
        this.tracks.delete(id);
      }
    } else if (existing && this.ctx) {
      existing.gain.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.08);
    } else {
      this.tracks.set(id, this.buildTrack(id));
    }
  }

  public setMasterVolume(value: number): void {
    this.masterVolume = Math.max(0, Math.min(1, value));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.masterVolume,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  /** 专注结束时播放一声温柔的颂钵提示音 */
  public playGentleBell(): void {
    try {
      const ctx = this.ensureContext();
      const now = ctx.currentTime;
      const freqs = [528, 792, 1056];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const amp = idx === 0 ? 0.16 : 0.06;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(amp, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4 - idx * 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.5);
      });
    } catch {
      // 忽略自动播放限制
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
