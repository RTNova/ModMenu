/**
 * Efectos de sonido sintetizados con WebAudio: cero assets, cero dependencias.
 */
export class Sfx {
  enabled = true;
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private blip(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  shoot(): void {
    this.blip(880, 0.07, 'square', 0.05, -600);
  }
  enemyShoot(): void {
    this.blip(320, 0.09, 'sawtooth', 0.04, -120);
  }
  hit(): void {
    this.blip(520, 0.05, 'triangle', 0.06, -200);
  }
  enemyDie(): void {
    this.blip(180, 0.18, 'sawtooth', 0.07, -140);
  }
  hurt(): void {
    this.blip(140, 0.25, 'square', 0.08, -60);
  }
  reload(): void {
    this.blip(440, 0.06, 'triangle', 0.05, 220);
  }
  wave(): void {
    this.blip(660, 0.3, 'triangle', 0.07, 340);
  }
  gameOver(): void {
    this.blip(220, 0.7, 'sawtooth', 0.08, -160);
  }
}
