// Procedural warm ambient urban soundscape via Web Audio API (zero external audio files)

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = true;
  private initialized = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public init(): void {
    if (this.initialized) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.0;
      master.connect(ctx.destination);

      // Warm low harmonic bed (55 Hz A1 + 82.4 Hz E2 subtle drone)
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.value = 55;
      const g1 = ctx.createGain();
      g1.gain.value = 0.12;
      osc1.connect(g1).connect(master);

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 82.41;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 180;
      const g2 = ctx.createGain();
      g2.gain.value = 0.045;
      osc2.connect(lp).connect(g2).connect(master);

      // Subtle slow LFO breathing on lowpass filter
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 55;
      lfo.connect(lfoGain).connect(lp.frequency);

      // Very gentle filtered night-air noise bed
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.25;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 320;
      noiseFilter.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.value = 0.025;
      noise.connect(noiseFilter).connect(ng).connect(master);

      osc1.start();
      osc2.start();
      lfo.start();
      noise.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.initialized = true;
    } catch {
      // Audio unavailable
    }
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (!this.initialized && !mute) {
      this.init();
    }
    if (this.ctx && this.masterGain) {
      if (this.ctx.state === 'suspended' && !mute) {
        this.ctx.resume().catch(() => {});
      }
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(mute ? 0.0 : 0.35, now, 0.22);
    }
  }

  public toggle(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /** Subtle tactile harmonic pulse on scene transition or intervention toggle */
  public playCue(pitchHz = 330): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitchHz, now);
      osc.frequency.exponentialRampToValueAtTime(pitchHz * 0.72, now + 0.14);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore cue failures
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
