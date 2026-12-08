/**
 * Tonleiterstufen hören (Entscheide 2026-12-07).
 *
 * Der Grundton klingt als Bordun (audio/drone.ts), darüber erklingen ein bis
 * acht Töne der eingestellten Leiter, frei gewürfelt; getippt wird je Ton
 * seine Stufe. Gehört wird also nicht ein Intervall zum vorigen Ton, sondern
 * jeder Ton gegen den Grundton.
 *
 * Gezählt wird in der eigenen Leiter (Entscheid 2026-12-07): in a-Moll ist c
 * die 3, nicht die ♭3. Nur chromatisch zählt es von Dur aus, mit ♭ und ♯
 * für die übrigen fünf Töne. Die Oktave des Grundtons ist wieder die 1.
 *
 * Beschriftet werden die Knöpfe mit Zahlen, Tonnamen (so geschrieben, wie
 * die Tonart sie schreibt: B in F-Dur) oder Silben. Die Silben sind relativ
 * wie im Tonika-Do (Entscheid 2026-12-07): Dur beginnt auf Do, Moll auf La,
 * jede Kirchentonart auf ihrer Silbe (dorisch Re, phrygisch Mi …); die
 * erhöhte Septime in harmonisch und melodisch Moll heisst Si, die erhöhte
 * Sexte in melodisch Moll Fi. Chromatisch auf Do, die übrigen Töne Ra, Ma,
 * Fi, Lo, Ta.
 *
 * Melodisch Moll klingt hier immer in der Form aufwärts: einzelne Töne haben
 * keine Richtung.
 */

import { OPTION_SETS } from '../content/options';
import type { DegreeOption, SelectOption } from '../content/schema';
import { SCALE_PATTERNS, SCALE_TYPES, isMinorScale, scaleName, scaleSignature, scaleTonics, type ScaleType } from '../music/scales';
import { germanNoteName, midi, parseIntervalLabel, transposeByInterval, type Pitch } from '../music/theory';
import {
  LIMITED_PLAYS,
  LIMIT_PLAYS_FILTER,
  TEMPO_FILTER,
  listeningEvents,
  preludeSounds,
  type Prelude,
} from './melodie-shared';
import type { Rng } from './rng';
import { insist, pitchKey, taskId } from './shared';
import { multi, range, single, toggle, type FilterValues, type Generator, type Question } from './types';

const CHROMATIC = 'chromatisch';

/** Die Stufen einer Leiter, in ihrer Reihenfolge. */
const DIATONIC = ['1', '2', '3', '4', '5', '6', '7'];

/** Chromatisch: alle zwölf, von Dur aus gezählt. */
const CHROMATIC_DEGREES = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

/** Chromatisch: das Intervall über dem Grundton je Stufe. */
const CHROMATIC_INTERVALS: Record<string, string> = {
  '1': 'r1',
  b2: 'k2',
  '2': 'g2',
  b3: 'k3',
  '3': 'g3',
  '4': 'r4',
  '#4': 'ü4',
  '5': 'r5',
  b6: 'k6',
  '6': 'g6',
  b7: 'k7',
  '7': 'g7',
};

/**
 * Halbtöne über dem Grundton je Stufe, wie sie im Lehrbuch stehen. Bewusst
 * noch einmal ausgeschrieben und nicht aus SCALE_PATTERNS abgeleitet: so ist
 * die Kontrolle in `generate` eine echte zweite Meinung.
 */
const SEMITONES: Record<ScaleType | typeof CHROMATIC, Record<string, number>> = {
  dur: { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 },
  'moll-natuerlich': { 1: 0, 2: 2, 3: 3, 4: 5, 5: 7, 6: 8, 7: 10 },
  'moll-harmonisch': { 1: 0, 2: 2, 3: 3, 4: 5, 5: 7, 6: 8, 7: 11 },
  'moll-melodisch': { 1: 0, 2: 2, 3: 3, 4: 5, 5: 7, 6: 9, 7: 11 },
  dorisch: { 1: 0, 2: 2, 3: 3, 4: 5, 5: 7, 6: 9, 7: 10 },
  phrygisch: { 1: 0, 2: 1, 3: 3, 4: 5, 5: 7, 6: 8, 7: 10 },
  lydisch: { 1: 0, 2: 2, 3: 4, 4: 6, 5: 7, 6: 9, 7: 11 },
  mixolydisch: { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 10 },
  lokrisch: { 1: 0, 2: 1, 3: 3, 4: 5, 5: 6, 6: 8, 7: 10 },
  [CHROMATIC]: { 1: 0, b2: 1, 2: 2, b3: 3, 3: 4, 4: 5, '#4': 6, 5: 7, b6: 8, 6: 9, b7: 10, 7: 11 },
};

/** Zahlen auf den Knöpfen; ♭ und ♯ zeichnet die Oberfläche mit Bravura. */
const NUMBER_LABELS: Record<string, string> = {
  b2: '♭2',
  b3: '♭3',
  '#4': '♯4',
  b6: '♭6',
  b7: '♭7',
};

const SYLLABLES = ['Do', 'Re', 'Mi', 'Fa', 'So', 'La', 'Ti'];

/** Mit welcher Silbe die Leiter beginnt: Dur auf Do, Moll auf La, die Kirchentonarten auf ihrer. */
const FIRST_SYLLABLE: Record<ScaleType, number> = {
  dur: 0,
  dorisch: 1,
  phrygisch: 2,
  lydisch: 3,
  mixolydisch: 4,
  'moll-natuerlich': 5,
  'moll-harmonisch': 5,
  'moll-melodisch': 5,
  lokrisch: 6,
};

const CHROMATIC_SYLLABLES: Record<string, string> = {
  '1': 'Do',
  b2: 'Ra',
  '2': 'Re',
  b3: 'Ma',
  '3': 'Mi',
  '4': 'Fa',
  '#4': 'Fi',
  '5': 'So',
  b6: 'Lo',
  '6': 'La',
  b7: 'Ta',
  '7': 'Ti',
};

/** Die Silbe einer Stufe (1–7) in einer Leiter; erhöhte Töne der Molls mit i. */
export function syllableOf(type: ScaleType, degree: number): string {
  if ((type === 'moll-harmonisch' || type === 'moll-melodisch') && degree === 7) return 'Si';
  if (type === 'moll-melodisch' && degree === 6) return 'Fi';
  return SYLLABLES[(FIRST_SYLLABLE[type] + degree - 1) % 7];
}

/** Die zwölf Grundtöne, wie sie die Einstellung anbietet. */
const TONICS: SelectOption[] = [
  { value: 'c', label: 'C' },
  { value: 'cis', label: 'Cis/Des' },
  { value: 'd', label: 'D' },
  { value: 'es', label: 'Dis/Es' },
  { value: 'e', label: 'E' },
  { value: 'f', label: 'F' },
  { value: 'fis', label: 'Fis/Ges' },
  { value: 'g', label: 'G' },
  { value: 'as', label: 'Gis/As' },
  { value: 'a', label: 'A' },
  { value: 'b', label: 'Ais/B' },
  { value: 'h', label: 'H' },
];

/**
 * Wo der Grundton der Melodie liegt: g bis fis¹. Die Melodie geht von dort
 * höchstens eine Oktave hinauf und hinunter und bleibt so in den
 * Klaviersamples (C bis c³); der Bordun liegt auf ihm und eine Oktave tiefer.
 */
const TONIC_LOWEST = 55;

/** Tonumfang, in Halbtönen um den Grundton (beide Enden eingeschlossen). */
const SPANS: Record<string, { low: number; high: number }> = {
  oktave: { low: 0, high: 12 },
  'um-grundton': { low: -7, high: 7 },
  'zwei-oktaven': { low: -12, high: 12 },
};

type Labels = 'zahlen' | 'namen' | 'silben';

const SCALE_OPTIONS: SelectOption[] = [...OPTION_SETS.scaleType, { value: CHROMATIC, label: 'chromatisch' }];

function isMode(scale: string): boolean {
  return scale !== CHROMATIC && scale !== 'dur' && !isMinorScale(scale as ScaleType);
}

const PRELUDE_OPTIONS: SelectOption[] = [
  { value: 'nichts', label: 'nichts' },
  { value: 'kadenz', label: 'Kadenz' },
  { value: 'stufen', label: '1 2 3 4 5 4 3 2 1' },
];

/**
 * Der Grundton in der Schreibweise mit den wenigsten Vorzeichen für diese
 * Leiter (Des-Dur, cis-Moll); bei Gleichstand mit ♭. Chromatisch wie Dur.
 */
function spelledTonic(type: ScaleType, pitchClass: number): Pitch {
  const candidates = scaleTonics(type, 7).filter((tonic) => ((midi(tonic) % 12) + 12) % 12 === pitchClass);
  insist(candidates.length > 0, `Keine Tonart ${type} auf Halbton ${pitchClass}`);
  const cost = (tonic: Pitch) => {
    const signature = scaleSignature(type, tonic) ?? 99;
    return Math.abs(signature) * 2 + (signature > 0 ? 1 : 0);
  };
  const best = candidates.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  // In die Lage der Melodie: g bis fis¹.
  let octave = best.octave;
  while (midi({ ...best, octave }) < TONIC_LOWEST) octave++;
  while (midi({ ...best, octave }) >= TONIC_LOWEST + 12) octave--;
  return { ...best, octave };
}

interface Filters extends FilterValues {
  scale: string;
  degrees: string[];
  length: number;
  tonic: string;
  fixedTonic: string;
  span: string;
  drone: string;
  droneSound: string;
  labels: string;
  prelude: string;
  tempo: number;
  limitPlays: boolean;
}

export const tonleiterstufenHoeren: Generator<Filters> = {
  id: 'tonleiterstufen-hoeren',
  topic: 'tonleitern',
  skill: 'hoeren',
  version: 1,
  title: 'Tonleiterstufen hören',
  instruction: 'Der Grundton klingt als Bordun. Darüber erklingen Töne der Tonleiter: tippe ihre Stufen.',

  filters: [
    {
      kind: 'single',
      key: 'scale',
      label: 'Tonleiter',
      options: SCALE_OPTIONS,
      hint: 'Melodisch Moll klingt hier immer in der Form aufwärts, mit grosser Sexte und Septime.',
    },
    {
      kind: 'multi',
      key: 'degrees',
      label: 'Abgefragte Stufen',
      options: CHROMATIC_DEGREES.map((value) => ({ value, label: NUMBER_LABELS[value] ?? value })),
      shownOptions: (values) =>
        single(values, 'scale', 'dur') === CHROMATIC
          ? CHROMATIC_DEGREES.map((value) => ({ value, label: NUMBER_LABELS[value] ?? value }))
          : DIATONIC.map((value) => ({ value, label: value })),
    },
    { kind: 'range', key: 'length', label: 'Töne je Aufgabe', min: 1, max: 8 },
    {
      kind: 'single',
      key: 'tonic',
      label: 'Grundton',
      options: [
        { value: 'fest', label: 'fest' },
        { value: 'wechselnd', label: 'wechselnd' },
      ],
    },
    {
      kind: 'single',
      key: 'fixedTonic',
      label: 'Fester Grundton',
      options: TONICS,
      slider: {},
      disabledBy: (values) => (single(values, 'tonic', 'fest') === 'wechselnd' ? 'Der Grundton wechselt mit jeder Aufgabe.' : null),
    },
    {
      kind: 'single',
      key: 'span',
      label: 'Tonumfang',
      options: [
        { value: 'oktave', label: 'Grundton bis Oktave' },
        { value: 'um-grundton', label: 'Quinte darunter bis Quinte darüber' },
        { value: 'zwei-oktaven', label: 'Oktave darunter bis Oktave darüber' },
      ],
    },
    {
      kind: 'single',
      key: 'drone',
      label: 'Bordun',
      options: [
        { value: 'durchgehend', label: 'durchgehend' },
        { value: 'beginn', label: 'nur zu Beginn' },
      ],
    },
    {
      kind: 'single',
      key: 'droneSound',
      label: 'Bordun-Klang',
      options: [
        { value: 'oktaven', label: 'Grundton' },
        { value: 'quinte', label: 'Grundton und Quinte' },
      ],
    },
    {
      kind: 'single',
      key: 'labels',
      label: 'Beschriftung',
      options: [
        { value: 'zahlen', label: '1 2 3' },
        { value: 'namen', label: 'C D E' },
        { value: 'silben', label: 'Do Re Mi' },
      ],
    },
    {
      kind: 'single',
      key: 'prelude',
      label: 'Vor Beginn spielen',
      options: PRELUDE_OPTIONS,
      // Eine Kadenz in dorisch wäre keine (melodie-shared.ts).
      shownOptions: (values) =>
        isMode(single(values, 'scale', 'dur')) ? PRELUDE_OPTIONS.filter((option) => option.value !== 'kadenz') : PRELUDE_OPTIONS,
      equivalent: { kadenz: 'stufen' },
    },
    TEMPO_FILTER,
    LIMIT_PLAYS_FILTER,
  ],

  defaults: {
    scale: 'dur',
    degrees: CHROMATIC_DEGREES,
    length: 1,
    tonic: 'fest',
    fixedTonic: 'c',
    span: 'oktave',
    drone: 'durchgehend',
    droneSound: 'oktaven',
    labels: 'zahlen',
    prelude: 'nichts',
    tempo: 72,
    limitPlays: false,
  },

  generate(values, rng: Rng): Question {
    const scaleValue = single(values, 'scale', 'dur');
    const scale = SCALE_OPTIONS.some((option) => option.value === scaleValue) ? scaleValue : 'dur';
    const chromatic = scale === CHROMATIC;
    const type: ScaleType = chromatic ? 'dur' : (scale as ScaleType);
    const order = chromatic ? CHROMATIC_DEGREES : DIATONIC;
    const wanted = multi(values, 'degrees', this.defaults.degrees);
    // Keine der Stufen dieser Leiter angekreuzt (nur chromatische): dann alle,
    // wie die Einstellungen es zeigen (FilterFields, withShown).
    const picked = order.filter((value) => wanted.includes(value));
    const allowed = picked.length > 0 ? picked : order;
    const count = Math.max(1, Math.min(8, Math.round(range(values, 'length', 1))));
    const span = SPANS[single(values, 'span', 'oktave')] ?? SPANS.oktave;
    const labels = single(values, 'labels', 'zahlen') as Labels;
    const droneMode = single(values, 'drone', 'durchgehend') === 'beginn' ? 'beginn' : 'durchgehend';
    const withFifth = single(values, 'droneSound', 'oktaven') === 'quinte';
    const tempo = Math.round(range(values, 'tempo', 72));
    const limitPlays = toggle(values, 'limitPlays', false);

    // Der Grundton: fest oder je Aufgabe neu.
    const fixed = TONICS.findIndex((option) => option.value === single(values, 'fixedTonic', 'c'));
    const pitchClass = single(values, 'tonic', 'fest') === 'wechselnd' ? rng.int(0, 11) : Math.max(0, fixed);
    const tonic = spelledTonic(type, pitchClass);

    /** Die Stufe über dem Grundton, in der Oktave über ihm. */
    const degreePitch = (value: string): Pitch =>
      transposeByInterval(
        tonic,
        parseIntervalLabel(chromatic ? CHROMATIC_INTERVALS[value] : SCALE_PATTERNS[type][Number(value) - 1]),
      );
    /** Jede Lage der Stufe im Tonumfang. */
    const placements = (value: string): Pitch[] => {
      const base = degreePitch(value);
      return [-1, 0, 1]
        .map((shift) => ({ ...base, octave: base.octave + shift }))
        .filter((pitch) => {
          const above = midi(pitch) - midi(tonic);
          return above >= span.low && above <= span.high;
        });
    };

    // Die Töne: je Ton erst die Stufe, dann ihre Lage. So kommt jede Stufe
    // gleich oft vor, auch wenn sie im Tonumfang zweimal liegt. Derselbe Ton
    // zweimal hintereinander nur, wenn es nicht anders geht.
    const degrees: string[] = [];
    const pitches: Pitch[] = [];
    for (let index = 0; index < count; index++) {
      const previous = pitches[index - 1];
      let value = rng.pick(allowed);
      let choices = placements(value).filter((pitch) => !previous || midi(pitch) !== midi(previous));
      for (let attempt = 0; attempt < 20 && choices.length === 0; attempt++) {
        value = rng.pick(allowed);
        choices = placements(value).filter((pitch) => !previous || midi(pitch) !== midi(previous));
      }
      if (choices.length === 0) choices = placements(value);
      degrees.push(value);
      pitches.push(rng.pick(choices));
    }

    // Nachgerechnet, unabhängig vom Bau: jeder Ton liegt so viele Halbtöne
    // über dem Grundton, wie seine Stufe im Lehrbuch hat, und im Tonumfang.
    const table = SEMITONES[chromatic ? CHROMATIC : type];
    pitches.forEach((pitch, index) => {
      const above = midi(pitch) - midi(tonic);
      insist(above >= span.low && above <= span.high, `${pitchKey(pitch)} liegt ausserhalb des Tonumfangs`);
      insist(
        ((above % 12) + 12) % 12 === table[degrees[index]],
        `${pitchKey(pitch)} ist nicht Stufe ${degrees[index]} über ${pitchKey(tonic)}`,
      );
    });

    const labelOf = (value: string): string => {
      if (labels === 'namen') {
        const pitch = degreePitch(value);
        return germanNoteName(pitch.step, pitch.alter);
      }
      if (labels === 'silben') return chromatic ? CHROMATIC_SYLLABLES[value] : syllableOf(type, Number(value));
      return NUMBER_LABELS[value] ?? value;
    };
    const options: DegreeOption[] = allowed.map((value) => ({
      value,
      label: labelOf(value),
      pitch: pitchKey(degreePitch(value)),
    }));

    // Der Bordun: der Grundton der Melodie und eine Oktave darunter, die
    // Quinte dazwischen. Tiefer gäbe ihn ein Telefon nicht wieder (drone.ts).
    const low = { ...tonic, octave: tonic.octave - 1 };
    const drone = [
      pitchKey(low),
      ...(withFifth ? [pitchKey(transposeByInterval(low, parseIntervalLabel('r5')))] : []),
      pitchKey(tonic),
    ];

    const preludeValue = single(values, 'prelude', 'nichts');
    const prelude: Prelude =
      preludeValue === 'kadenz' ? (isMode(scale) ? 'stufen' : 'kadenz') : preludeValue === 'stufen' ? 'stufen' : 'nichts';
    const sounds = prelude === 'nichts' ? undefined : preludeSounds(prelude, type, tonic, pitches);

    const id = taskId('ts', rng);
    const many = count > 1;
    const intro =
      droneMode === 'beginn'
        ? 'Der Grundton klingt als Bordun und verklingt dann.'
        : 'Der Grundton klingt als Bordun.';
    const before =
      prelude === 'kadenz'
        ? ' Zuerst erklingt eine Kadenz.'
        : prelude === 'stufen'
          ? ' Zuerst erklingt die Tonleiter bis zur Quinte und zurück.'
          : '';
    const task = many
      ? ` Danach erklingen ${count} Töne: tippe ihre Stufen der Reihe nach.`
      : ' Danach erklingt ein Ton: tippe seine Stufe.';

    return {
      task: {
        id,
        kind: 'degrees',
        options,
        layout: chromatic ? 'keys' : 'row',
        accept: degrees,
        points: count,
      },
      audio: { id, kind: 'melody', tempo, countIn: false },
      // Auch was vor Beginn erklingt, folgt dem eingestellten Tempo.
      melody: listeningEvents(pitches, sounds, tempo, { preludeInTempo: true }),
      drone: { pitches: drone, mode: droneMode },
      instruction: intro + before + task,
      hint: many
        ? 'Jedes Antippen füllt den nächsten Platz, ⌫ nimmt den letzten zurück. Nach dem Prüfen klingt jeder Knopf über dem Bordun.'
        : 'Nach dem Prüfen klingt jeder Knopf über dem Bordun.',
      context: chromatic ? `Grundton ${germanNoteName(tonic.step, tonic.alter)}, chromatisch` : scaleName(type, tonic),
      maxPlays: limitPlays ? LIMITED_PLAYS : undefined,
    };
  },
};

/** Für Tests: welche Tonleitern die Übung kennt. */
export const DEGREE_SCALES = [...SCALE_TYPES, CHROMATIC];
