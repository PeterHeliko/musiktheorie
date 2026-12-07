/**
 * Der Bordun der Übung «Tonleiterstufen hören» (Entscheide 2026-12-07).
 *
 * Angenehm, im Hintergrund, weich: ein Grundton in zwei Oktaven unter der
 * Melodie, auf Wunsch mit der Quinte dazwischen. Synthetisch, nicht aus
 * Samples (Entscheid 2026-12-07): er muss beliebig lange halten, und sein
 * Klang soll sich deutlich vom Klavier der Melodie abheben. Gehört wird ja
 * nicht er, sondern die Melodie gegen ihn.
 *
 * Der Klang: je Ton zwei Oszillatoren, um wenige Cent gegeneinander
 * verstimmt, sodass sie langsam schweben; ihre Obertöne nehmen sanft ab, und
 * ein Tiefpass nimmt alles Scharfe weg. Der Tiefpass atmet sehr langsam,
 * damit der Klang nicht steht wie ein Prüfton. Die Quinte ist rein gestimmt:
 * ein gehaltener Zusammenklang schwebt sonst hörbar.
 *
 * Der Ablauf:
 *  - `enter`: blendet ein, und die Melodie beginnt erst, wenn er eine Weile
 *    allein geklungen hat. Klingt er schon (nächste Aufgabe, gleicher
 *    Grundton), klingt er einfach weiter. Ein anderer Grundton blendet über.
 *  - `leave`: blendet aus.
 *  - `release`: blendet aus, wenn nicht gleich wieder `enter` kommt. So
 *    klingt er zwischen zwei Aufgaben durch und verstummt, wenn die Übung
 *    endet oder verlassen wird.
 * Geht die Seite in den Hintergrund, verstummt er.
 */

import { midi, parsePitch } from '../music/theory';
import { player } from './player';

/**
 * Gesamtpegel, gemessen gegen die Klaviersamples (Chromium, offline
 * gerendert, 2026-12-07): ein Klavierton hat in seiner ersten Sekunde rund
 * −21 dBFS RMS, der Bordun um −29 dBFS, also gut 8 dB darunter. Über einem
 * Hochpass bei 300 Hz, grob wie ein Telefonlautsprecher, liegt er 13 bis
 * 17 dB unter der Melodie: der tiefe Grundton fällt dort weg. Deshalb trägt
 * die obere Oktave mehr als die untere (WEIGHT).
 */
const LEVEL = 0.12;

/** Einblenden: Zeitkonstante (s); nach gut einer Sekunde ist er da. */
const FADE_IN = 0.4;
/** Ausblenden: Zeitkonstante (s). */
const FADE_OUT = 0.35;
/** So lange klingt er frisch eingeblendet allein, bis die Melodie beginnt (s). */
export const ALONE = 2;
/** Klingt er schon, beginnt die Melodie nach diesem kurzen Atem (s). */
const BREATH = 0.5;
/** So lange darf zwischen `release` und dem nächsten `enter` vergehen (ms). */
const GRACE = 700;

/** Verstimmung der beiden Oszillatoren je Ton, in Cent. */
const DETUNE = [-4, 4];
/** Obertöne: so viele, und so steil fallen sie ab (Amplitude 1/n^SLOPE). */
const HARMONICS = 12;
const SLOPE = 1.1;
/** Tiefpass: Grenzfrequenz (Hz), Güte, und wie weit er langsam atmet. */
const CUTOFF = 1300;
const RESONANCE = 0.3;
const BREATHING = { rate: 0.07, depth: 150 };

/**
 * Gewicht je Ton: die obere Oktave trägt (sie bleibt auch auf dem Telefon
 * hörbar), der tiefe Grundton gibt Fülle, die Quinte stützt.
 */
const WEIGHT = { root: 0.38, octave: 0.48, fifth: 0.26 };

/** Klangfarbe aller Oszillatoren; je Kontext einmal gebaut. */
const waves = new WeakMap<BaseAudioContext, PeriodicWave>();

function waveFor(context: BaseAudioContext): PeriodicWave {
  let wave = waves.get(context);
  if (!wave) {
    const real = new Float32Array(HARMONICS + 1);
    const imag = new Float32Array(HARMONICS + 1);
    for (let n = 1; n <= HARMONICS; n++) imag[n] = 1 / Math.pow(n, SLOPE);
    wave = context.createPeriodicWave(real, imag);
    waves.set(context, wave);
  }
  return wave;
}

/**
 * Die Frequenzen der Töne, vom tiefsten aus gerechnet: Oktaven genau
 * verdoppelt, Quinten rein (3:2). Gleichstufig wäre die Quinte zwei Cent zu
 * tief, und im Halten hörte man das als Schweben.
 */
export function droneFrequencies(pitches: readonly string[]): { frequency: number; weight: number }[] {
  const values = pitches.map((pitch) => midi(parsePitch(pitch)));
  const lowest = Math.min(...values);
  const base = 440 * Math.pow(2, (lowest - 69) / 12);
  return values.map((value) => {
    const above = value - lowest;
    const octaves = Math.floor(above / 12);
    const within = above % 12;
    if (within === 7) return { frequency: base * 1.5 * Math.pow(2, octaves), weight: WEIGHT.fifth };
    if (within !== 0) return { frequency: 440 * Math.pow(2, (value - 69) / 12), weight: WEIGHT.fifth };
    return { frequency: base * Math.pow(2, octaves), weight: above === 0 ? WEIGHT.root : WEIGHT.octave };
  });
}

/**
 * Baut den Klang und blendet ihn ab `at` ein. Auch in einem
 * OfflineAudioContext verwendbar: so lässt sich sein Pegel messen.
 */
export function startDroneVoices(
  context: BaseAudioContext,
  output: AudioNode,
  pitches: readonly string[],
  at: number,
): { fade: GainNode; sources: AudioScheduledSourceNode[] } {
  const fade = context.createGain();
  fade.gain.setValueAtTime(0, at);
  fade.gain.setTargetAtTime(LEVEL, at, FADE_IN);

  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = CUTOFF;
  filter.Q.value = RESONANCE;
  filter.connect(fade).connect(output);

  const wave = waveFor(context);
  const sources: AudioScheduledSourceNode[] = [];
  for (const { frequency, weight } of droneFrequencies(pitches)) {
    for (const cents of DETUNE) {
      const oscillator = context.createOscillator();
      oscillator.setPeriodicWave(wave);
      oscillator.frequency.value = frequency;
      oscillator.detune.value = cents;
      const gain = context.createGain();
      gain.gain.value = weight / DETUNE.length;
      oscillator.connect(gain).connect(filter);
      oscillator.start(at);
      sources.push(oscillator);
    }
  }

  const breathing = context.createOscillator();
  breathing.frequency.value = BREATHING.rate;
  const depth = context.createGain();
  depth.gain.value = BREATHING.depth;
  breathing.connect(depth).connect(filter.frequency);
  breathing.start(at);
  sources.push(breathing);

  return { fade, sources };
}

function fadeOut(group: { fade: GainNode; sources: AudioScheduledSourceNode[] }, at: number): void {
  group.fade.gain.setTargetAtTime(0, at, FADE_OUT);
  // Nach acht Zeitkonstanten ist er unhörbar (−70 dB).
  for (const source of group.sources) source.stop(at + FADE_OUT * 8);
}

interface Group {
  key: string;
  fade: GainNode;
  sources: AudioScheduledSourceNode[];
  /** Ab dann hat er eine Weile allein geklungen (Zeit des Kontexts). */
  readyAt: number;
}

class Drone {
  private group: Group | null = null;
  private releaseTimer: ReturnType<typeof setTimeout> | null = null;
  private watching = false;

  /**
   * Lässt den Bordun klingen und sagt, ab wann (Zeit des Kontexts) die
   * Melodie beginnen darf. `alone`: so lange soll er mindestens allein
   * klingen, auch wenn er schon läuft (nur zu Beginn: sonst wäre er gleich
   * wieder weg).
   */
  enter(pitches: readonly string[], { alone = BREATH }: { alone?: number } = {}): number {
    this.cancelRelease();
    let context: AudioContext;
    let output: AudioNode;
    try {
      ({ context, output } = player.mixer());
    } catch {
      return 0;
    }
    if (context.state !== 'running') void context.resume();
    this.watchVisibility();

    const key = pitches.join(' ');
    const now = context.currentTime;
    if (this.group?.key === key) return Math.max(this.group.readyAt, now + alone);
    if (this.group) fadeOut(this.group, now);
    const start = now + 0.02;
    const { fade, sources } = startDroneVoices(context, output, pitches, start);
    this.group = { key, fade, sources, readyAt: start + ALONE };
    return Math.max(this.group.readyAt, now + alone);
  }

  /** Blendet aus, ab `at` (Zeit des Kontexts) oder sofort. */
  leave(at?: number): void {
    this.cancelRelease();
    const group = this.group;
    if (!group) return;
    this.group = null;
    const now = group.fade.context.currentTime;
    fadeOut(group, Math.max(now, at ?? now));
  }

  /** Blendet aus, wenn nicht gleich wieder `enter` kommt (nächste Aufgabe). */
  release(): void {
    this.cancelRelease();
    if (!this.group) return;
    this.releaseTimer = globalThis.setTimeout(() => this.leave(), GRACE);
  }

  private cancelRelease(): void {
    if (this.releaseTimer === null) return;
    globalThis.clearTimeout(this.releaseTimer);
    this.releaseTimer = null;
  }

  private watchVisibility(): void {
    if (this.watching || typeof document === 'undefined') return;
    this.watching = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.leave();
    });
  }
}

/** Ein Bordun für die ganze Seite, wie es nur einen Abspieler gibt. */
export const drone = new Drone();
