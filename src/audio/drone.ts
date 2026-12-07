/**
 * Der Bordun der Übung «Tonleiterstufen hören» (Entscheide 2026-12-07).
 *
 * Angenehm, im Hintergrund, weich: der Grundton der Melodie und eine Oktave
 * darunter, auf Wunsch mit der Quinte dazwischen. Nicht tiefer: ein
 * Telefonlautsprecher gibt unter etwa 250 Hz kaum etwas wieder, und ein
 * tiefer Bordun bestünde dort nur noch aus seinen Obertönen. So klang der
 * erste Versuch auf dem iPhone scharf (Entscheid 2026-12-07). Synthetisch, nicht aus
 * Samples (Entscheid 2026-12-07): er muss beliebig lange halten, und sein
 * Klang soll sich deutlich vom Klavier der Melodie abheben. Gehört wird ja
 * nicht er, sondern die Melodie gegen ihn.
 *
 * Der Klang (Entscheid 2026-12-07, nach dem ersten Versuch): je Ton ein
 * einziger Oszillator mit wenigen, schnell leiser werdenden Obertönen, weich
 * wie eine gedackte Orgelpfeife. Nichts schwebt: keine Verstimmung, kein
 * Atmen, Oktaven genau, die Quinte rein, und gestimmt auf das Klavier (siehe
 * PIANO_CENTS). Der erste Versuch, verstimmte Paare mit vielen Obertönen,
 * klang zu scharf und schwebte.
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
 * Die Klangfarbe: Stärke der Teiltöne 1, 2, 3 …, das Gewicht je Ton und der
 * Gesamtpegel. Der Pegel ist gegen die Klaviersamples gemessen (Chromium,
 * offline gerendert): ein Klavierton hat in seiner ersten Sekunde rund
 * −21 dBFS RMS, der Bordun liegt deutlich darunter. Die obere Oktave trägt,
 * denn auf dem Telefonlautsprecher fehlt die untere fast ganz.
 */
export interface Timbre {
  partials: number[];
  weight: { root: number; octave: number; fifth: number };
  level: number;
}

export const TIMBRE: Timbre = {
  partials: [1, 0.25, 0.08],
  weight: { root: 0.35, octave: 0.55, fifth: 0.3 },
  // Um −29 dBFS RMS, gut 8 dB unter dem Klavier; auf dem Telefon (Hochpass
  // bei 300 Hz) je nach Grundton −26 bis −37 dBFS. Zuerst 2 dB leiser, das
  // war auf dem iPhone etwas zu leise (Entscheid 2026-12-07).
  level: 0.068,
};

/**
 * So viele Cent tiefer als gleichstufig klingen die Klaviersamples in der
 * Lage des Grundtons (MIDI 55 bis 66, g bis fis¹), je Halbton ab c. Gemessen
 * am Grundton der Samples, über zwei Zeitfenster gemittelt, auf halbe Cent
 * gerundet (2026-12-07). Ein Bordun genau auf 440 Hz schwebte gegen den
 * gespielten Grundton: c¹ liegt fast 4 Cent tief, das sind bei 262 Hz eine
 * halbe Schwebung je Sekunde. Neu erzeugte Samples brauchen neue Werte.
 */
const PIANO_CENTS = [-4, -4.5, -1.5, -2, -1, -1, -3, -2.5, -3, -3, -3, -2.5];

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

/** Die Wellenform; je Kontext und Klangfarbe einmal gebaut. */
const waves = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

function waveFor(context: BaseAudioContext, partials: readonly number[]): PeriodicWave {
  let byPartials = waves.get(context);
  if (!byPartials) waves.set(context, (byPartials = new Map()));
  const key = partials.join(' ');
  let wave = byPartials.get(key);
  if (!wave) {
    const real = new Float32Array(partials.length + 1);
    const imag = new Float32Array(partials.length + 1);
    partials.forEach((amplitude, index) => (imag[index + 1] = amplitude));
    // Nicht auf 1 normiert: so bestimmen `partials` und `level` den Pegel allein.
    wave = context.createPeriodicWave(real, imag, { disableNormalization: true });
    byPartials.set(key, wave);
  }
  return wave;
}

/**
 * Die Frequenzen der Töne, vom tiefsten aus gerechnet: Oktaven genau
 * verdoppelt, Quinten rein (3:2), alles so tief, wie das Klavier auf dem
 * Grundton klingt (PIANO_CENTS). Gleichstufig wäre die Quinte zwei Cent zu
 * tief, und im Halten hörte man das als Schweben.
 */
export function droneFrequencies(
  pitches: readonly string[],
  weight: Timbre['weight'] = TIMBRE.weight,
): { frequency: number; weight: number }[] {
  const values = pitches.map((pitch) => midi(parsePitch(pitch)));
  const lowest = Math.min(...values);
  const cents = PIANO_CENTS[((lowest % 12) + 12) % 12];
  const base = 440 * Math.pow(2, (lowest - 69) / 12 + cents / 1200);
  return values.map((value) => {
    const above = value - lowest;
    const octaves = Math.floor(above / 12);
    const within = above % 12;
    if (within === 0) return { frequency: base * Math.pow(2, octaves), weight: above === 0 ? weight.root : weight.octave };
    const ratio = within === 7 ? 1.5 : Math.pow(2, within / 12);
    return { frequency: base * ratio * Math.pow(2, octaves), weight: weight.fifth };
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
  timbre: Timbre = TIMBRE,
): { fade: GainNode; sources: AudioScheduledSourceNode[] } {
  const fade = context.createGain();
  // Stereo hinaus, wie die Klaviersamples. Firefox baut den Begrenzer neu
  // auf, sobald sich die Zahl der Kanäle an seinem Eingang ändert, und ein
  // frischer Begrenzer setzt aus und blendet dann ein. Mit einem Bordun in
  // Mono riss beim ersten Klavierton alles kurz ab, und der Ton setzte weich
  // ein (gemessen 2026-12-07).
  fade.channelCount = 2;
  fade.channelCountMode = 'explicit';
  fade.gain.setValueAtTime(0, at);
  fade.gain.setTargetAtTime(timbre.level, at, FADE_IN);
  fade.connect(output);

  const wave = waveFor(context, timbre.partials);
  const sources: AudioScheduledSourceNode[] = [];
  for (const { frequency, weight } of droneFrequencies(pitches, timbre.weight)) {
    const oscillator = context.createOscillator();
    oscillator.setPeriodicWave(wave);
    oscillator.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.value = weight;
    oscillator.connect(gain).connect(fade);
    oscillator.start(at);
    sources.push(oscillator);
  }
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
