class AudioAlertService {
  private ctx: AudioContext | null = null;
  private loopTimer: number | null = null;
  private isPlayingAlert = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {
        // Autoplay policy may block until user interacts
      });
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playToneBurst(volume = 0.7, frequencyA = 880, frequencyB = 660): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const gainLevel = Math.max(0.05, Math.min(1, volume)) * 0.25;

    const scheduleBeep = (startOffset: number, freq: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(gainLevel, now + startOffset + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.03);
    };

    scheduleBeep(0, frequencyA, 0.22);
    scheduleBeep(0.28, frequencyB, 0.22);
    scheduleBeep(0.56, frequencyA, 0.28);
  }

  public playAcknowledgeChime(volume = 0.5): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const gainLevel = Math.max(0.05, Math.min(1, volume)) * 0.14;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public startEmergencyLoop(volume = 0.7): void {
    if (this.isPlayingAlert) return;
    this.isPlayingAlert = true;
    this.playToneBurst(volume);
    this.loopTimer = window.setInterval(() => {
      if (!this.isPlayingAlert) return;
      this.playToneBurst(volume);
    }, 2400);
  }

  public stopEmergencyLoop(): void {
    this.isPlayingAlert = false;
    if (this.loopTimer !== null) {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }
}

export const audioAlertService = new AudioAlertService();
