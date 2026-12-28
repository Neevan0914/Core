import type { TrackerEvent } from '../engine/types';

const MUTE_KEY = 'core.muted';

/** Spoken and beeped feedback, since you can't read a screen mid push-up. */
export class Feedback {
  muted = localStorage.getItem(MUTE_KEY) === '1';
  private audio: AudioContext | null = null;
  private lastCue = '';
  private lastCueAt = -Infinity;

  /** Must be called from a tap, or browsers keep audio blocked. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    this.audio ??= new AudioContext();
    void this.audio.resume();
  }

  toggle(): boolean {
    this.muted = !this.muted;
    localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    if (this.muted) this.stop();
    return this.muted;
  }

  stop(): void {
    window.speechSynthesis?.cancel();
  }

  handle(event: TrackerEvent): void {
    if (this.muted) return;
    switch (event.type) {
      case 'ready':
        this.beep(660, 0.12);
        this.say('Go');
        break;
      case 'rep':
        this.beep(880, 0.09);
        this.say(String(event.count));
        break;
      case 'fault':
        this.beep(200, 0.22);
        this.sayCue(event.cue);
        break;
      case 'reject':
        this.beep(160, 0.28);
        this.sayCue(event.cue);
        break;
      case 'ended':
        this.beep(160, 0.5);
        this.say(`${event.cue}. ${Math.floor(event.heldMs / 1000)} seconds`);
        break;
    }
  }

  say(text: string): void {
    if (this.muted || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.15;
    speechSynthesis.speak(utterance);
  }

  /** A fault is announced when spotted and again when the rep is voided; say it once. */
  private sayCue(cue: string): void {
    const now = performance.now();
    if (cue === this.lastCue && now - this.lastCueAt < 3000) return;
    this.lastCue = cue;
    this.lastCueAt = now;
    this.say(cue);
  }

  private beep(frequency: number, seconds: number): void {
    if (!this.audio) return;
    const { currentTime: t } = this.audio;
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(this.audio.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }
}
