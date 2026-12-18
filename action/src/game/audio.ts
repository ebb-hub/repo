/**
 * Synthesised sound: every clang, slash and thump is built from oscillators and noise at play time,
 * so the game ships with no audio files. Metal uses inharmonic partials (struck-bar ratios),
 * flesh hits are a low body thump under a short noise burst, and whooshes are swept band-passed noise.
 */
class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuf!: AudioBuffer;
  private verb!: ConvolverNode;
  private verbSend!: GainNode;
  private ambience: AudioNode[] = [];
  muted = false;

  /** Must run from a user gesture (browsers keep audio locked until then). */
  init(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    // White noise, reused by every noisy sound.
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // A short plate reverb from decaying noise: the rooftop is open, so keep it small.
    const len = ctx.sampleRate * 1.4;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = ir.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    this.verb = ctx.createConvolver();
    this.verb.buffer = ir;
    this.verbSend = ctx.createGain();
    this.verbSend.gain.value = 0.28;
    this.verbSend.connect(this.verb).connect(this.master);
    this.startAmbience();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.ctx) this.master.gain.value = m ? 0 : 0.55;
  }

  private get now(): number {
    return this.ctx!.currentTime;
  }

  private out(node: AudioNode, wet = true): void {
    node.connect(this.master);
    if (wet) node.connect(this.verbSend);
  }

  private noise(dur: number, type: BiquadFilterType, f0: number, f1: number, q: number, gain: number, attack = 0.005, when = 0): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = this.now + when;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g);
    this.out(g);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, opts: { to?: number; attack?: number; when?: number; wet?: boolean } = {}): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = this.now + (opts.when ?? 0);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    this.out(g, opts.wet ?? true);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Struck metal: partials of a free bar (1, 2.76, 5.40, 8.93) with a sharp click on top. */
  private metal(base: number, dur: number, gain: number): void {
    const ratios = [1, 2.756, 5.404, 8.933];
    ratios.forEach((r, i) => this.tone(base * r * (1 + (Math.random() - 0.5) * 0.01), dur / (1 + i * 0.6), 'sine', gain / (1 + i * 0.8)));
    this.noise(0.05, 'highpass', 5000, 3000, 0.7, gain * 0.9, 0.001);
  }

  whoosh(weight = 1): void {
    this.noise(0.16 + weight * 0.1, 'bandpass', 600 + weight * 200, 2600, 1.6, 0.22 * weight, 0.05);
  }
  hit(heavy = false): void {
    this.tone(heavy ? 95 : 140, heavy ? 0.28 : 0.16, 'sine', heavy ? 0.9 : 0.6, { to: 45 });
    this.noise(heavy ? 0.22 : 0.12, 'lowpass', 3200, 400, 0.8, heavy ? 0.6 : 0.42, 0.002);
    this.noise(0.06, 'bandpass', 1800, 900, 2, 0.25, 0.001);
  }
  /** Sword on sword. A perfect deflect rings brighter and longer. */
  clang(perfect: boolean): void {
    this.metal(perfect ? 880 + Math.random() * 120 : 520 + Math.random() * 80, perfect ? 1.1 : 0.45, perfect ? 0.38 : 0.26);
    if (perfect) this.tone(1760, 0.6, 'triangle', 0.05, { when: 0.01 });
  }
  block(): void {
    this.metal(310 + Math.random() * 40, 0.25, 0.22);
    this.noise(0.1, 'lowpass', 1200, 300, 0.7, 0.3);
  }
  /** Warning for an attack that can't be blocked: a rising brass chime. */
  peril(): void {
    this.tone(660, 0.35, 'square', 0.06, { to: 990, wet: false });
    this.tone(1320, 0.4, 'sine', 0.12, { when: 0.06 });
  }
  /** A deathblow: a deep drum, a long sizzle and a cymbal swell. */
  execute(): void {
    this.tone(70, 0.9, 'sine', 1.0, { to: 30 });
    this.noise(0.9, 'lowpass', 6000, 200, 0.5, 0.45, 0.004);
    this.metal(220, 1.6, 0.2);
  }
  slice(): void {
    this.noise(0.25, 'highpass', 2500, 7000, 1, 0.35, 0.002);
    this.tone(2400, 0.2, 'sine', 0.06, { to: 900 });
  }
  shatter(): void {
    for (let i = 0; i < 6; i++) this.tone(2000 + Math.random() * 3000, 0.25 + Math.random() * 0.3, 'sine', 0.06, { when: i * 0.02 });
    this.noise(0.4, 'highpass', 4000, 8000, 0.5, 0.3, 0.002);
  }
  crush(): void {
    this.tone(55, 0.5, 'sine', 1.0, { to: 28 });
    this.noise(0.45, 'lowpass', 900, 80, 0.7, 0.7, 0.003);
  }
  bolt(): void {
    this.noise(0.12, 'bandpass', 3000, 1200, 3, 0.18, 0.002);
    this.tone(320, 0.08, 'square', 0.04, { to: 160, wet: false });
  }
  spell(color: 'green' | 'blue'): void {
    const f = color === 'green' ? 220 : 440;
    this.tone(f, 0.5, 'sawtooth', 0.05, { to: f * 2.5 });
    this.noise(0.4, 'bandpass', f * 4, f * 10, 4, 0.12, 0.05);
  }
  focusIn(): void {
    this.tone(220, 0.9, 'sawtooth', 0.08, { to: 55, attack: 0.02 });
    this.noise(0.7, 'lowpass', 8000, 300, 0.4, 0.25, 0.01);
  }
  focusOut(): void {
    this.tone(60, 0.5, 'sine', 0.2, { to: 240 });
  }
  dodge(perfect: boolean): void {
    this.noise(0.2, 'bandpass', 1400, 500, 1.4, 0.2, 0.01);
    if (perfect) {
      this.tone(1046, 0.9, 'sine', 0.1);
      this.tone(1568, 0.9, 'sine', 0.06, { when: 0.05 });
    }
  }
  hurt(): void {
    this.tone(110, 0.25, 'sine', 0.8, { to: 50 });
    this.noise(0.25, 'lowpass', 2000, 200, 0.9, 0.5);
  }
  slam(): void {
    this.tone(48, 0.9, 'sine', 1.0, { to: 25 });
    this.noise(0.8, 'lowpass', 1600, 60, 0.6, 0.8, 0.003);
  }
  /** A bell for the Mourning Toll, and the gong for a new wave. */
  bell(low = false): void {
    const base = low ? 110 : 196;
    [1, 2, 2.4, 3, 4.2, 5.4].forEach((r, i) => this.tone(base * r, 3.5 / (1 + i * 0.4), 'sine', 0.22 / (1 + i)));
  }
  combo(level: number): void {
    const notes = [523, 659, 784, 1046, 1318];
    this.tone(notes[Math.min(level, notes.length - 1)], 0.35, 'triangle', 0.1);
  }

  /** The revolver: a sharp crack, a chest-deep thump and a brassy ring from the shard chamber. */
  gunshot(deadCalm = false): void {
    this.noise(0.09, 'highpass', 1800, 900, 0.7, 0.75, 0.0005);
    this.tone(deadCalm ? 70 : 95, deadCalm ? 0.45 : 0.22, 'sine', 0.95, { to: 38 });
    this.noise(deadCalm ? 0.7 : 0.4, 'lowpass', 2600, 160, 0.6, 0.35, 0.002);
    this.tone(1180 + Math.random() * 80, 0.25, 'triangle', 0.05, { when: 0.01 });
  }
  /** An empty chamber. */
  dryFire(): void {
    this.metal(2600, 0.06, 0.1);
  }
  /** The gun slapped back into its holster. */
  holster(): void {
    this.noise(0.08, 'bandpass', 900, 500, 1.2, 0.16, 0.002);
    this.metal(1400, 0.08, 0.05);
  }

  /** Wind across the rooftop and a soft rain hiss, looped for the whole fight. */
  private startAmbience(): void {
    const ctx = this.ctx!;
    const mk = (type: BiquadFilterType, freq: number, q: number, gain: number) => {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(f).connect(g).connect(this.master);
      src.start();
      this.ambience.push(src);
      return f;
    };
    mk('highpass', 6000, 0.5, 0.025);
    const wind = mk('bandpass', 400, 0.8, 0.05);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = 220;
    lfo.connect(lg).connect(wind.frequency);
    lfo.start();
  }
}

export const sfx = new Sfx();
