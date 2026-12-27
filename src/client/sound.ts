import type { Size } from "../engine/types.ts";
import { session } from "./session.ts";

/** Sons fabriqués à la volée : aucun fichier à télécharger. */
let audio: AudioContext | null = null;
let muted = session.muted();
const listeners = new Set<() => void>();

/** Les navigateurs n'autorisent le son qu'après un premier geste. */
export function prepareSound(): void {
  const unlock = () => {
    if (muted) return;
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  };
  addEventListener("pointerdown", unlock);
  addEventListener("keydown", unlock);
}

export const isMuted = () => muted;
export function setMuted(next: boolean): void {
  muted = next;
  session.saveMuted(next);
  listeners.forEach((notify) => notify());
  if (!next) {
    audio ??= new AudioContext();
    void audio.resume().then(() => sounds.reaction());
  }
}
export function onMuteChange(notify: () => void): () => void {
  listeners.add(notify);
  return () => void listeners.delete(notify);
}

interface Tone { at: number; from: number; to?: number; length: number; type?: OscillatorType; volume?: number }

function tone({ at, from, to = from, length, type = "sine", volume = 0.25 }: Tone): void {
  const start = audio!.currentTime + at;
  const source = audio!.createOscillator();
  const gain = audio!.createGain();
  source.type = type;
  source.frequency.setValueAtTime(from, start);
  source.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(gain).connect(audio!.destination);
  source.start(start);
  source.stop(start + length + 0.02);
}

let noise: AudioBuffer | null = null;
/** Souffle filtré : la partie « bois » d'un choc. */
function knock(at: number, frequency: number, length: number, volume: number): void {
  const rate = audio!.sampleRate;
  if (!noise) {
    noise = audio!.createBuffer(1, rate / 2, rate);
    noise.getChannelData(0).forEach((_, i, data) => { data[i] = Math.random() * 2 - 1; });
  }
  const start = audio!.currentTime + at;
  const source = audio!.createBufferSource();
  const filter = audio!.createBiquadFilter();
  const gain = audio!.createGain();
  source.buffer = noise;
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  filter.Q.value = 2.5;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter).connect(gain).connect(audio!.destination);
  source.start(start, 0, length);
}

function perform(play: () => void, vibration: number[]): void {
  if (muted || document.hidden) return;
  // Sans geste préalable, le navigateur refuse la vibration : l'appel est alors sans effet.
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(vibration);
  // Encore en cours d'activation au premier geste : les notes programmées sortiront dès qu'il sera prêt.
  if (audio) play();
}

/** Instant où un pion en vol touche le plateau, en secondes. */
const LANDING = 0.36;
const PITCH: Record<Size, number> = { 1: 1.7, 2: 1.2, 3: 0.85, 4: 0.62 };

function toc(at: number, size: Size): void {
  knock(at, 900 * PITCH[size], 0.06, 0.9);
  tone({ at, from: 230 * PITCH[size], to: 110 * PITCH[size], length: 0.12, volume: 0.35 });
}

export const sounds = {
  place: (size: Size) => perform(() => toc(LANDING, size), [0, 340, 18]),
  swallow: (size: Size) => perform(() => {
    toc(LANDING, size);
    tone({ at: LANDING + 0.06, from: 480, to: 120, length: 0.2, volume: 0.3 });
    tone({ at: LANDING + 0.24, from: 190, to: 420, length: 0.09, volume: 0.22 });
  }, [0, 340, 25, 50, 45]),
  reveal: () => perform(() => {
    for (let i = 0; i < 9; i++) knock(i * 0.036, 320, 0.05, 0.18 + i * 0.07);
    tone({ at: 0.3, from: 520, to: 1040, length: 0.18, type: "triangle", volume: 0.18 });
  }, [12, 25, 12, 25, 12, 25, 60]),
  win: () => perform(() => {
    [523, 659, 784, 1047].forEach((from, i) =>
      tone({ at: 0.6 + i * 0.12, from, length: i === 3 ? 0.7 : 0.2, type: "triangle", volume: 0.24 }));
  }, [0, 600, 50, 60, 50, 60, 160]),
  lose: () => perform(() => {
    tone({ at: 0.6, from: 330, to: 300, length: 0.28, type: "triangle" });
    tone({ at: 0.88, from: 247, to: 165, length: 0.6, type: "triangle" });
  }, [0, 600, 220]),
  draw: () => perform(() => {
    tone({ at: 0.6, from: 392, length: 0.22, type: "triangle" });
    tone({ at: 0.84, from: 392, length: 0.35, type: "triangle" });
  }, [0, 600, 60]),
  reaction: () => perform(() => tone({ at: 0, from: 480, to: 960, length: 0.1, volume: 0.2 }), [15]),
};
