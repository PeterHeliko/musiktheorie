/* Herkunft: musiktheorie-scorm/src/content/schema.ts (Stand 2026-08-21), über das Projekt «training».
   Wird hier eigenständig weitergeführt; es gibt keinen Abgleich mit dem Original mehr. */
/**
 * Datenmodell des Aufgabensatzes.
 *
 * Der gesamte Prüfungsinhalt steht in `exam.ts` als typisierte Daten — kein
 * Aufgabentext ist im UI-Code fest verdrahtet. Wer Aufgaben ändern will,
 * fasst nur diese eine Datei an.
 *
 * Aus neun ursprünglich geplanten Aufgabentypen sind drei geworden: fast
 * jede Aufgabe ist im Kern «optionales Notenbild + optionales Hörbeispiel +
 * Auswahlfelder». Nur die Noteneingabe und die Freitexttabelle brauchen
 * eigene Formen.
 */

import type { Duration, Step } from '../music/theory';

// ---------------------------------------------------------------------------
// Notenbild
// ---------------------------------------------------------------------------

export interface NoteSpec {
  /** Tonhöhen wie «g4», «fis4», «hes3». Leer bei einer Pause. */
  keys?: string[];
  duration: Duration;
  dotted?: boolean;
  rest?: boolean;
  /** Text unter der Note, z.B. eine Ziffer oder ein Fragezeichen. */
  annotation?: string;
  /** Hebt die Note farblich hervor (vorgegebene Töne in Eingabeaufgaben). */
  highlight?: boolean;
  /** Blass darstellen — Platzhalter, die noch auszufüllen sind. */
  muted?: boolean;
  /**
   * Nur ein Vorzeichen zeichnen, ohne Notenkopf — für die frei gesetzten
   * Vorzeichen der Tonart-Aufgabe. Die Höhe ergibt sich aus `keys`.
   * (Ein Notenkopf auf «durchsichtig» zu stellen genügt nicht: VexFlow zeichnet
   * das Vorzeichen in dieselbe SVG-Gruppe und würde es mit ausblenden.)
   */
  glyph?: 'sharp' | 'flat' | 'natural';
  /**
   * Leerstelle: belegt Platz im Takt und zeigt nur die Annotation, zeichnet
   * aber kein Zeichen. Wichtig für die Ergänzungsaufgaben — eine sichtbare
   * Platzhalter-Pause würde den gesuchten Notenwert verraten.
   */
  placeholder?: boolean;
  /**
   * Vorschau: zeigt blass und blau, was ein Klick setzen würde. Zählt nicht
   * zur Antwort.
   */
  preview?: boolean;
  /**
   * Zusätzliche Vorschau-Köpfe an einer bestehenden Note — für Aufgaben, bei
   * denen zu einem vorgegebenen Ton dazugesetzt wird.
   */
  previewKeys?: string[];
  /**
   * Nach dem Prüfen: selbst gesetzte Note grün (richtig) oder rot (falsch).
   * «usual» (bernsteinfarben): so stünde es üblicherweise, das Gesetzte ist
   * aber auch richtig (Vorzeichen in einer anderen Oktave). «corrected»
   * (ebenso bernsteinfarben): erst falsch, dann richtig gesungen (Melodie
   * vom Blatt).
   */
  mark?: 'correct' | 'wrong' | 'usual' | 'corrected';
  /**
   * Dasselbe je Notenkopf eines Akkords, in der Reihenfolge von `keys` —
   * für frei gesetzte Akkorde, bei denen einzelne Töne falsch sein können.
   */
  keyMarks?: ('correct' | 'wrong')[];
}

export interface MeasureSpec {
  notes: NoteSpec[];
  /** Untersystem, nur bei clef === 'grand'. */
  bass?: NoteSpec[];
  /**
   * Beginnt eine neue Zeile unter der vorigen, wieder mit Schlüssel und
   * Tonart (render.ts). Nicht beim Klaviersystem.
   */
  newLine?: boolean;
}

export interface ScoreSpec {
  clef: 'treble' | 'bass' | 'grand';
  /** Schlüssel weglassen — für Zeichen-Legenden, wo er nur Ballast wäre. */
  hideClef?: boolean;
  /** VexFlow-Kürzel, z.B. «Eb». Weglassen = keine Vorzeichen. */
  keySignature?: string;
  /**
   * Vorzeichen vor den Noten wie im Notensatz üblich: nur, wo ein Ton von dem
   * abweicht, was Tonart und Takt vorgeben (fis in G-Dur ohne ♯, f mit ♮).
   * Ohne: vor jedem erhöhten oder erniedrigten Ton, wie bei der Eingabe.
   */
  accidentalsByKey?: boolean;
  timeSignature?: string;
  measures: MeasureSpec[];
  /** Breite in Pixeln; wird bei Bedarf responsiv skaliert. */
  width?: number;
  /**
   * Anzeigegrösse gegenüber der Zeichengrösse; ohne Angabe SCORE_SCALE
   * (render.ts). Grösser heisst: grössere Noten bei gleicher Zeichenbreite.
   */
  scale?: number;
  /**
   * In der Übungsansicht so gross wie möglich: das Bild bekommt die Höhe, die
   * neben dem Rest der Aufgabe übrig bleibt. Der Rest — die Antwortknöpfe —
   * ist immer ganz sichtbar; das Bild wird dafür notfalls klein. Nie breiter
   * als die Spalte und nie grösser als `maxScale` (auf grossen Bildschirmen
   * würde es sonst riesig). Umgesetzt in Score.tsx; `scale` gilt nur bis zur
   * ersten Messung.
   */
  fit?: {
    maxScale: number;
    /**
     * Kleiner nicht, auch wenn dann gescrollt werden muss — für Systeme, in
     * die gesetzt wird: zu klein trifft man keine Linie mehr.
     */
    minScale?: number;
  };
  /**
   * Platz über der obersten und unter der untersten Notenlinie, in
   * Zeicheneinheiten (Linienabstand 10). Ohne Angabe so viel, wie VexFlow
   * oben vorsieht, und genug für tiefe Hilfslinien unten. Wer weiss, wie weit
   * seine Noten reichen, spart damit leere Fläche.
   */
  space?: { above: number; below: number };
  /** Schlussstrich zeichnen. */
  endBar?: boolean;
  /**
   * Zeichen eng aneinander setzen statt über den Takt zu verteilen. Für frei
   * gesetzte Vorzeichen: nur dicht beieinander sehen sie wie ein
   * Tonartvorzeichen aus und nicht wie einzelne Noten.
   */
  tightSpacing?: boolean;
}

// ---------------------------------------------------------------------------
// Klaviatur
// ---------------------------------------------------------------------------

/**
 * Eine Klaviatur als Bild. Tasten heissen hier MIDI-Nummern (60 = c¹): eine
 * Taste kennt keine Schreibweise — fis und ges sind dieselbe.
 */
export interface KeyboardSpec {
  /** Tiefste und höchste Taste, beide einschliesslich; beide weiss. */
  low: number;
  high: number;
  /** Vorgegebene Tasten, mit einem Punkt markiert. */
  marked?: number[];
}

// ---------------------------------------------------------------------------
// Auswahlfelder
// ---------------------------------------------------------------------------

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectField {
  /** Eindeutig innerhalb der Aufgabe; bildet zusammen mit ihr die Antwort-ID. */
  id: string;
  label?: string;
  /** Namen einer wiederverwendbaren Optionsliste aus OPTION_SETS. */
  optionSet?: string;
  options?: SelectOption[];
  correct: string;
  /**
   * Weitere Werte, die ebenso richtig sind. Für eine schwarze Taste: sie
   * heisst cis oder des, beides stimmt. Die Rückmeldung nennt `correct` zuerst.
   */
  alsoCorrect?: string[];
  points: number;
  /** Als Knopfraster statt als Auswahlliste darstellen (kurze Antworten). */
  buttons?: boolean;
  /**
   * Besondere Anordnung des Knopfrasters. «intervals»: nach Intervallgrösse
   * gruppiert — hochkant zeilenweise (Sekunden, Terzen, …), quer in zwei
   * Reihen wie eine Klaviatur (kleine zwischen den grossen).
   * «sizes»: die Intervallgrössen der Grobbestimmung — hochkant zwei je
   * Zeile, quer alle in einer Reihe.
   * «notes»: Tonnamen, eine Spalte je Stammton (c … h), darüber die mit ♯,
   * darunter die mit ♭. Fehlende Namen lassen ihren Platz frei. Tonarten
   * («Es-Dur», «c-Moll») stehen beim Tonnamen ihres Grundtons.
   */
  buttonLayout?: 'intervals' | 'sizes' | 'notes';
}

// ---------------------------------------------------------------------------
// Aufgabentypen
// ---------------------------------------------------------------------------

interface TaskBase {
  id: string;
  /** Fragetext; darf einfaches Markup wie <b> enthalten. */
  prompt?: string;
}

/** Optionales Notenbild und/oder Hörbeispiel plus Auswahlfelder. */
export interface SelectTask extends TaskBase {
  kind: 'select';
  score?: ScoreSpec;
  /** Klaviatur als Bild, statt oder neben dem Notenbild. Nur zum Ansehen. */
  keyboard?: KeyboardSpec;
  /** Datei in public/audio/ ohne Endung; erzeugt einen Abspielknopf. */
  audio?: string;
  fields: SelectField[];
  /**
   * 'side' stellt die Auswahlfelder neben das Notenbild statt darunter.
   * Spart Höhe — im Moodle-Fenster die knappere Ressource.
   */
  layout?: 'side';
  /** Auswahlfelder in so vielen Spalten anordnen (nur mit layout: 'side'). */
  fieldColumns?: number;
}

/** Eine Aufgabe der Noteneingabe. Der Modus bestimmt Werkzeuge und Bewertung. */
export interface NotationTask extends TaskBase {
  kind: 'notation';
  mode: 'pitch' | 'melody' | 'rhythm' | 'rest' | 'keysig' | 'mark' | 'chord';
  audio?: string;
  /** Ausgangslage: vorgegebene Noten, Schlüssel, Taktart. */
  score: ScoreSpec;
  /** Erwartete Lösung; Bedeutung hängt vom Modus ab (siehe scoring/). */
  solution: NotationSolution;
  points: number;
  /** Zusätzliche Auswahlfelder, z.B. die Bezeichnung des gebildeten Akkords. */
  fields?: SelectField[];
  /**
   * Werkzeugleiste ohne Vorzeichen: es werden nur Stammtöne gesetzt. Für
   * Aufgaben, in denen Vorzeichen gar nicht vorkommen (Grobbestimmung).
   */
  noAccidentals?: boolean;
  /**
   * Tonnamen auf der Tastatur setzen keinen Ton. Wo der Name die Frage ist
   * («Setze fis»), würde die Taste F die Aufgabe lösen. Die Pfeile bleiben.
   */
  noNameKeys?: boolean;
}

export type NotationSolution =
  /** pitch: erwartete Tonhöhen je Eingabeplatz. */
  | { type: 'pitch'; slots: PitchSlotSolution[] }
  /** melody: Tonhöhen- und Rhythmusfolge, getrennt bewertet. */
  | { type: 'melody'; measures: NoteSpec[][]; pitchPoints: number; rhythmPoints: number }
  /** rhythm/rest: der fehlende Wert je Takt. */
  | { type: 'slot'; slots: { measure: number; duration: Duration; dotted?: boolean }[] }
  /** keysig: Vorzeichen in vorgeschriebener Reihenfolge. */
  | { type: 'keysig'; accidentals: number }
  /** mark: die Zwischenräume (0-basierter Index des linken Nachbarn). */
  | { type: 'mark'; gaps: number[] }
  /**
   * chord: ein frei gesetzter Akkord, im Klaviersystem auf beide Systeme
   * verteilt. Bewertet nach `rule`; `example` ist eine richtige Lösung, die
   * nach einem Fehler grün daneben steht (oben, und im Klaviersystem unten).
   */
  | { type: 'chord'; rule: ChordRule; example: { upper: string[]; lower?: string[] } };

export interface PitchSlotSolution {
  /** Index des Eingabeplatzes im Notenbild. */
  slot: number;
  /** Zulässige Tonhöhen; mehrere, wenn auf- und abwärts erlaubt sind. */
  accept: string[];
  /** Mehrere Töne gleichzeitig (Akkord) statt eines einzelnen. */
  chord?: boolean;
  /**
   * Darf leer bleiben: die wiederholte Oktave am Ende einer Tonleiter
   * (Entscheid 2026-11-24). Gesetzt muss der Ton trotzdem stimmen.
   */
  optional?: boolean;
}

/** Freitexttabelle — wird nicht automatisch bewertet. */
export interface TextTableTask extends TaskBase {
  kind: 'text-table';
  columns: { id: string; label: string; width?: string; multiline?: boolean }[];
  rows: number;
}

/**
 * Singen: ein Ausgangston erklingt und steht da, gesungen wird ein Ton dazu.
 * Bewertet wird nach den Regeln in `sing/judge.ts`; die Antwort sind die
 * gehaltenen Töne (`SingAnswer`).
 */
export interface SingTask extends TaskBase {
  kind: 'sing';
  /** Notenbild mit dem Ausgangston. */
  score: ScoreSpec;
  /** Ausgangston, wie er erklingt und dasteht («e4»). */
  reference: string;
  /**
   * Gesuchter Ton in der notierten Lage. Gesungen zählt er in jeder Oktave.
   * Bei `sequence` der letzte Ton der Folge.
   */
  target: string;
  /**
   * Mehrere Töne nacheinander statt eines (Dreiklänge singen): in der
   * verlangten Reihenfolge, der erste ist der Ausgangston. Bewertet nach
   * `judgeSequence` (sing/judge.ts).
   */
  sequence?: string[];
  /** So weit darf der gesungene Ton danebenliegen (Cent). */
  tolerance: number;
  /**
   * Nach dem Urteil spielt «Abspielen» die Folge nur nacheinander, ohne
   * Zusammenklang — bei einer Tonleiter wäre er ein Cluster.
   */
  melodic?: boolean;
  /**
   * Mit Metronom, in Schlägen pro Minute (Entscheid 2026-11-24): nach dem
   * Ausgangston wird eingezählt, dann ist auf jeden Schlag ein Ton der Folge
   * dran, der erste eingeschlossen. Jeder Schlag wird für sich bewertet
   * (`judgeTimed`); die Zeit wartet nicht. Ohne: Ton für Ton, wie lange man
   * braucht (`judgeSequence`).
   */
  tempo?: number;
  /**
   * Der letzte Ton der Folge ist frei: die wiederholte Oktave am Ende einer
   * Tonleiter. Ton für Ton wartet die Aufgabe nach dem vorletzten kurz, ob
   * er noch kommt (Entscheid 2026-11-24); im Tempo darf der letzte Schlag
   * stumm bleiben. Gesungen muss er stimmen.
   */
  optionalLast?: boolean;
  /** So lange muss ein Ton ruhig gehalten sein, bis er zählt (ms); ohne: HOLD_MS. */
  holdMs?: number;
  /**
   * Die ganze Folge steht von Anfang an im System, wie eine Melodie vom Blatt
   * (Entscheid 2026-11-25): der Ton, der als Nächstes dran ist, steht blau,
   * ein richtig gesungener wird grün, einer mit falschem Versuch rot und
   * bleibt es. Übergangen wird dann nur die Wiederholung des eben gesungenen
   * Tons (`SequenceGoal.repeats`), denn in einer Melodie kommt fast jeder
   * Ton schon vorher vor.
   */
  notated?: boolean;
  /**
   * Was vor dem Ausgangston erklingt («Vor Beginn spielen»): Klänge mit
   * Dauer in Vierteln zu 60 Schlägen (eine Viertel = eine Sekunde). Der
   * Ausgangston folgt immer danach.
   */
  prelude?: { pitches: string[]; quarters: number }[];
  /**
   * «Ohne Fehlerurteil»: falsche Töne beenden die Aufgabe nicht, gesungen
   * wird bis zum richtigen (sing/judge.ts).
   */
  untilRight?: boolean;
  points: number;
}

/**
 * Ein Akkord, der frei gesetzt oder gespielt wird: in jeder Lage, mit
 * Verdopplungen, im Klaviersystem auch über beide Systeme verteilt. Richtig
 * ist er, wenn alle Akkordtöne da sind, kein anderer Ton, und — wo verlangt —
 * der tiefste und der höchste Ton die richtigen Akkordglieder sind
 * (Entscheid 2026-11-24). Im Notenbild zählt die Schreibweise (fis, nicht
 * ges), auf der Klaviatur nur die Taste.
 */
export interface ChordRule {
  /** Die Akkordtöne, Grundton zuerst («d4», «fis4», «a4»); die Oktave zählt nicht. */
  tones: string[];
  /** Index in `tones`: dieser Ton muss unten liegen (Umkehrung). */
  lowest?: number;
  /** Index in `tones`: dieser Ton muss oben liegen (Lage). */
  highest?: number;
}

/**
 * Auf der Klaviatur spielen: angetippt wird eine Taste, «Prüfen» wertet sie.
 * Die Antwort sind die gewählten Tasten (`KeyboardAnswer`).
 *
 * Mit `chord` wird ein Akkord gespielt: jedes Antippen nimmt eine Taste dazu
 * oder wieder weg, und bewertet wird nach `ChordRule`.
 */
export interface KeyboardTask extends TaskBase {
  kind: 'keyboard';
  /** Umfang und vorgegebene Tasten. */
  keyboard: KeyboardSpec;
  /** Notenbild über der Klaviatur, etwa die Note, deren Taste gesucht ist. */
  score?: ScoreSpec;
  /**
   * Richtige Tasten; genau eine davon ist zu wählen. Bei `chord` eine
   * richtige Lösung, alle Tasten zusammen.
   */
  accept: number[];
  /** Ein Akkord statt einer Taste. */
  chord?: ChordRule;
  /**
   * Eine Tonleiter markieren: jedes Antippen nimmt eine Taste dazu oder weg,
   * richtig ist genau `accept` — die Töne ab dem vorgegebenen Grundton bis zur
   * Oktave, ohne ihn. Den Grundton (`keyboard.marked`) tippt man nicht an.
   */
  scale?: boolean;
  /** Tasten aus `accept`, die fehlen dürfen: die Oktave des Grundtons. */
  optional?: number[];
  /**
   * Nur weisse Tasten lassen sich wählen — für Aufgaben ohne Vorzeichen
   * (Grobbestimmung). Eine schwarze Taste hat dort keine Grösse: c–dis ist
   * eine Sekunde, c–es eine Terz.
   */
  whiteOnly?: boolean;
  /** Angetippte Tasten erklingen. */
  sound?: boolean;
  /**
   * Eine gehörte Melodie spielen (Entscheide 2026-11-25/26): jede angetippte
   * Taste klingt und füllt den nächsten leeren Platz im System (`score`),
   * bis alle gefüllt sind; danach klingt sie nur noch. Zurücknehmen gibt es
   * nicht. `accept` sind alle Tasten der Melodie in ihrer Reihenfolge, auch
   * die erste: sie steht grau im System, markiert ist keine.
   */
  melody?: MelodyKeys;
  /**
   * Wie die Rückmeldung eine Taste nennt: als Intervall von der Taste `from`
   * aus — in Halbtönen gezählt («kleine Terz aufwärts», Feinbestimmung) oder
   * in weissen Tasten («Terz aufwärts», Grobbestimmung) — oder mit ihrem
   * Tonnamen («fis/ges»).
   */
  describe:
    | { from: number; by: 'semitones' | 'steps' }
    | { by: 'name' }
    | { by: 'chord' }
    | { by: 'scale' }
    | { by: 'melody' };
  points: number;
}

/** Wie gespielte Tasten einer Melodie im System stehen (`KeyboardTask.melody`). */
export interface MelodyKeys {
  /**
   * Die Melodie, wie notiert («fis5»). Eine richtig gespielte Taste steht
   * genau so da; nach einem Fehler steht sie so grün im System darunter.
   */
  written: string[];
  /**
   * Wie jede andere Taste dasteht, je Halbton ab c (12 Einträge): nach der
   * Tonart, mit den Tönen der Melodie (die erhöhte Septime in Moll); sonst
   * mit ♯ in Kreuz- und ohne Tonart, mit ♭ in B-Tonarten.
   */
  spelling: { step: Step; alter: number }[];
}

/**
 * Tonleiterstufen hören (Entscheide 2026-12-07): über einem Bordun erklingen
 * ein oder mehrere Töne, getippt wird je Ton seine Stufe. Bei einem Ton ist
 * das Antippen die Antwort; bei mehreren füllt jedes Antippen den nächsten
 * Platz, und sind alle voll, wird geprüft. Die Antwort ist `DegreeAnswer`.
 */
export interface DegreeTask extends TaskBase {
  kind: 'degrees';
  /** Die Knöpfe, in der Reihenfolge der Leiter. */
  options: DegreeOption[];
  /**
   * «row»: eine Reihe, solange sie Platz hat. «keys»: chromatisch, zwei
   * Reihen wie eine Klaviatur, die erniedrigten und erhöhten Stufen oben
   * zwischen den anderen (Entscheid 2026-12-07).
   */
  layout: 'row' | 'keys';
  /** Die Stufen der erklungenen Töne, der Reihe nach (Werte aus `options`). */
  accept: string[];
  points: number;
}

export interface DegreeOption {
  /** «1» … «7», chromatisch auch «b2», «b3», «#4», «b6», «b7». */
  value: string;
  /** Wie eingestellt: «3», «E», «Mi». */
  label: string;
  /**
   * So klingt die Stufe nach dem Prüfen, wenn der Knopf angetippt wird: in
   * der Lage über dem Grundton, über dem Bordun.
   */
  pitch: string;
}

export type Task = SelectTask | NotationTask | TextTableTask | SingTask | KeyboardTask | DegreeTask;

// ---------------------------------------------------------------------------
// Aufbau der Prüfung
// ---------------------------------------------------------------------------

export interface Exercise {
  id: string;
  /** Überschrift der Aufgabe, z.B. «Intervalle notieren». */
  title: string;
  /** Arbeitsanweisung. */
  instruction: string;
  /** Zusätzlicher Hinweis, z.B. zur Bedienung. */
  hint?: string;
  /** Wie oft darf ein Hörbeispiel dieser Aufgabe abgespielt werden? */
  maxPlays?: number;
  /** Gemeinsame Legende, z.B. die Notenzeichen A–D in der Zuordnungsaufgabe. */
  legend?: { label: string; score: ScoreSpec }[];
  tasks: Task[];
}

export interface Section {
  id: string;
  title: string;
  intro?: string;
  exercises: Exercise[];
}

export interface Exam {
  title: string;
  subtitle?: string;
  /** Text auf der Startseite. */
  welcome: string;
  sections: Section[];
}
