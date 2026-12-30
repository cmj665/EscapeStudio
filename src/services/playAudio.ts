import type { FeedbackKind } from "../domain/playFeedback";

let context: AudioContext | undefined;

function audio() {
  const Ctor = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return undefined;
  context ??= new Ctor();
  if (context.state === "suspended") void context.resume();
  return context;
}

function tone(frequency: number, duration: number, type: OscillatorType, gain = 0.05, delay = 0) {
  const ctx = audio();
  if (!ctx) return;
  const oscillator = ctx.createOscillator();
  const amp = ctx.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  amp.gain.value = gain;
  oscillator.connect(amp);
  amp.connect(ctx.destination);
  const start = ctx.currentTime + delay;
  oscillator.start(start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.stop(start + duration + 0.02);
}

export function playFeedbackSound(kind: FeedbackKind) {
  if (kind === "fail") {
    tone(140, 0.16, "square", 0.04);
    return;
  }
  if (kind === "unlock" || kind === "success") {
    tone(520, 0.12, "sine", 0.05);
    tone(780, 0.16, "sine", 0.04, 0.1);
    return;
  }
  if (kind === "open") {
    tone(180, 0.1, "triangle", 0.045);
    return;
  }
  if (kind === "pickup") {
    tone(880, 0.06, "sine", 0.035);
    return;
  }
  tone(240, 0.1, "triangle", 0.04);
}
