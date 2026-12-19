/** 程序化 Web Audio API 音效引擎：零外部文件，低延迟，含空间回声与子弹时间低频压制 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.masterFilter = this.ctx.createBiquadFilter();
    this.masterFilter.type = 'lowpass';
    this.masterFilter.frequency.value = 18000;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.72;
    this.masterFilter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    // 预生成 1.5s 白噪
    const len = Math.floor(this.ctx.sampleRate * 1.5);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.unlocked = true;
  }

  /** 子弹时间开启时降低主滤波频率，制造水下/时空凝固听感 */
  setBulletTime(active: boolean): void {
    if (!this.ctx || !this.masterFilter) return;
    const now = this.ctx.currentTime;
    this.masterFilter.frequency.cancelScheduledValues(now);
    this.masterFilter.frequency.setTargetAtTime(active ? 1100 : 18000, now, active ? 0.08 : 0.14);
  }

  play(name: string, volume = 1, pitch = 1): void {
    if (!this.ctx || !this.masterFilter || !this.noiseBuf) return;
    if (this.ctx.state === 'suspended') return;
    const t = this.ctx.currentTime;

    switch (name) {
      case 'shot':
        this.playShot(t, volume, pitch);
        break;
      case 'bolt':
        this.playBolt(t, volume);
        break;
      case 'killcam':
        this.playKillCamEnter(t, volume);
        break;
      case 'headshot':
        this.playHeadshot(t, volume);
        break;
      case 'hit':
        this.playHit(t, volume, pitch);
        break;
      case 'bell':
        this.playBell(t, volume);
        break;
      case 'glass':
        this.playGlass(t, volume);
        break;
      case 'explosion':
        this.playExplosion(t, volume);
        break;
      case 'snap':
        this.playSnap(t, volume);
        break;
      case 'steam':
        this.playSteam(t, volume);
        break;
      case 'click':
        this.playClick(t, volume);
        break;
      case 'alert':
        this.playAlert(t, volume);
        break;
      case 'heartbeat':
        this.playHeartbeat(t, volume);
        break;
      case 'reload':
        this.playBolt(t, volume * 0.9);
        break;
      case 'complete':
        this.playComplete(t, volume);
        break;
      default:
        break;
    }
  }

  private playShot(t: number, vol: number, pitch: number): void {
    const ctx = this.ctx!;
    // 重击低音
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.24);
    g.gain.setValueAtTime(0.62 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(g);
    g.connect(this.masterFilter!);
    osc.start(t);
    osc.stop(t + 0.35);

    // 爆裂噪音 + 远山回声
    for (let e = 0; e < 3; e++) {
      const delay = e === 0 ? 0 : e * 0.22 + 0.08;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf!;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime((e === 0 ? 1850 : 650) * pitch, t + delay);
      f.Q.value = e === 0 ? 0.65 : 1.1;
      const ng = ctx.createGain();
      const peak = (e === 0 ? 0.7 : 0.22 / e) * vol;
      ng.gain.setValueAtTime(peak, t + delay);
      ng.gain.exponentialRampToValueAtTime(0.001, t + delay + (e === 0 ? 0.42 : 0.55));
      src.connect(f);
      f.connect(ng);
      ng.connect(this.masterFilter!);
      src.start(t + delay);
      src.stop(t + delay + 0.6);
    }
  }

  private playBolt(t: number, vol: number): void {
    const ctx = this.ctx!;
    const clicks = [0, 0.14, 0.31, 0.44];
    const freqs = [1550, 920, 1280, 1850];
    clicks.forEach((dt, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freqs[i], t + dt);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.45, t + dt + 0.05);
      g.gain.setValueAtTime(0.11 * vol, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.06);
      osc.connect(g);
      g.connect(this.masterFilter!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.07);
    });
  }

  private playKillCamEnter(t: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.65);
    g.gain.setValueAtTime(0.45 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.72);
    osc.connect(g);
    g.connect(this.masterGain!); // 绕过低通保持震撼
    osc.start(t);
    osc.stop(t + 0.76);
  }

  private playHeartbeat(t: number, vol: number): void {
    const ctx = this.ctx!;
    [0, 0.18].forEach((dt, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 68 : 54, t + dt);
      osc.frequency.exponentialRampToValueAtTime(28, t + dt + 0.14);
      g.gain.setValueAtTime((i === 0 ? 0.35 : 0.24) * vol, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.16);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.18);
    });
  }

  private playHeadshot(t: number, vol: number): void {
    const ctx = this.ctx!;
    // 清脆叮鸣 + 骨裂短促噪点
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1480, t);
    osc.frequency.exponentialRampToValueAtTime(980, t + 0.14);
    g.gain.setValueAtTime(0.24 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.2);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf!;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1100;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.32 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.masterGain!);
    src.start(t);
    src.stop(t + 0.14);
  }

  private playHit(t: number, vol: number, pitch: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    g.gain.setValueAtTime(0.24 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  private playBell(t: number, vol: number): void {
    const ctx = this.ctx!;
    const ratios = [1, 2.0, 2.76, 4.07];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(196 * r, t);
      g.gain.setValueAtTime((0.28 / (idx + 1)) * vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 2.4 / (idx * 0.45 + 1));
      osc.connect(g);
      g.connect(this.masterFilter!);
      osc.start(t);
      osc.stop(t + 2.6);
    });
  }

  private playGlass(t: number, vol: number): void {
    const ctx = this.ctx!;
    for (let i = 0; i < 6; i++) {
      const dt = Math.random() * 0.08;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2200 + Math.random() * 2600, t + dt);
      osc.frequency.exponentialRampToValueAtTime(900 + Math.random() * 600, t + dt + 0.09);
      g.gain.setValueAtTime(0.09 * vol, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.12);
      osc.connect(g);
      g.connect(this.masterFilter!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.13);
    }
  }

  private playExplosion(t: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(22, t + 0.9);
    g.gain.setValueAtTime(0.58 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.0);
    osc.connect(g);
    g.connect(this.masterFilter!);
    osc.start(t);
    osc.stop(t + 1.05);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf!;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(950, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 1.2);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.65 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.masterFilter!);
    src.start(t);
    src.stop(t + 1.3);
  }

  private playSnap(t: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(840, t);
    osc.frequency.exponentialRampToValueAtTime(190, t + 0.18);
    g.gain.setValueAtTime(0.24 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g);
    g.connect(this.masterFilter!);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  private playSteam(t: number, vol: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf!;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.28 * vol, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.75);
    src.connect(f);
    f.connect(ng);
    ng.connect(this.masterFilter!);
    src.start(t);
    src.stop(t + 0.8);
  }

  private playClick(t: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, t);
    g.gain.setValueAtTime(0.1 * vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 0.045);
  }

  private playAlert(t: number, vol: number): void {
    const ctx = this.ctx!;
    [0, 0.16].forEach((dt) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(740, t + dt);
      g.gain.setValueAtTime(0.12 * vol, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.11);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.12);
    });
  }

  private playComplete(t: number, vol: number): void {
    const ctx = this.ctx!;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const dt = i * 0.11;
      osc.frequency.setValueAtTime(f, t + dt);
      g.gain.setValueAtTime(0.16 * vol, t + dt);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + dt);
      osc.stop(t + dt + 0.6);
    });
  }
}
