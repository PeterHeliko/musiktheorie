/**
 * Tonleiterstufen hören (Entscheide 2026-12-07): ein Knopf je Stufe, und bei
 * mehreren Tönen darüber ein Platz je Ton.
 *
 *  - Ein Ton: Antippen ist die Antwort. Danach wie alle Antwortknöpfe: die
 *    eigene Wahl grün oder rot, die richtige grün umrandet.
 *  - Mehrere Töne: jedes Antippen füllt den nächsten Platz, ⌫ nimmt den
 *    letzten zurück. Sind alle voll, wird geprüft (QuestionView). Danach ist
 *    jeder Platz grün oder rot, unter einem roten steht die richtige Stufe.
 *  - Vor dem Prüfen sind die Knöpfe stumm, sonst liesse sich jede Stufe
 *    durchprobieren. Danach klingt jeder angetippte Knopf über dem Bordun:
 *    so hört man, wie die eigene Wahl geklungen hätte.
 *
 * Die Knöpfe stehen in einer Reihe, solange sie Platz hat; chromatisch in
 * zwei Reihen wie eine Klaviatur, die erniedrigten und erhöhten Stufen oben
 * zwischen den anderen. Fehlende Stufen lassen dort ihren Platz frei, damit
 * jede immer an derselben Stelle steht.
 *
 * Auf dem Rechner tippen die Ziffern 1 bis 7 die Stufe dieser Nummer, ⌫
 * nimmt zurück.
 */

import { useEffect, useRef } from 'preact/hooks';
import { drone as droneSound } from '../audio/drone';
import { player } from '../audio/player';
import type { DegreeOption, DegreeTask } from '../content/schema';
import type { DroneCue } from '../generators/types';
import { parsePitch } from '../music/theory';
import type { DegreeAnswer } from '../scoring';
import { useExam } from '../state';
import { OptionLabel, spokenLabel } from './FilterFields';
import { shortcutAllowed } from './keyboard';

/** Ein angetippter Knopf klingt so lange und dann aus (s). */
const TAP_SECONDS = 1.4;
const TAP_RELEASE = 1;

/**
 * Chromatisch: Spalte (von 14) und Reihe je Stufe. Unten die sieben Stufen
 * der Durleiter, je zwei Spalten breit; oben die übrigen auf der Fuge
 * zwischen ihren Nachbarn, wie die schwarzen Tasten.
 */
const KEY_PLACES: Record<string, { column: number; row: 'upper' | 'lower' }> = {
  '1': { column: 1, row: 'lower' },
  b2: { column: 2, row: 'upper' },
  '2': { column: 3, row: 'lower' },
  b3: { column: 4, row: 'upper' },
  '3': { column: 5, row: 'lower' },
  '4': { column: 7, row: 'lower' },
  '#4': { column: 8, row: 'upper' },
  '5': { column: 9, row: 'lower' },
  b6: { column: 10, row: 'upper' },
  '6': { column: 11, row: 'lower' },
  b7: { column: 12, row: 'upper' },
  '7': { column: 13, row: 'lower' },
};

export function DegreeTaskView({
  task,
  drone,
  revealed,
}: {
  task: DegreeTask;
  drone?: DroneCue;
  /** Geprüft: Plätze und Knöpfe zeigen richtig und falsch, die Knöpfe klingen. */
  revealed: boolean;
}) {
  const { answer, setAnswer, readOnly } = useExam();
  const given = answer<DegreeAnswer>(task.id)?.values ?? [];
  const many = task.accept.length > 1;
  const labelOf = (value: string | undefined) => task.options.find((option) => option.value === value)?.label ?? '';

  // Nur zu Beginn: nach dem Prüfen kommt der Bordun zurück, damit die Knöpfe
  // gegen ihn klingen. Durchgehend klingt er ohnehin noch.
  useEffect(() => {
    if (revealed && drone?.mode === 'beginn') droneSound.enter(drone.pitches);
  }, [revealed]);

  const press = (option: DegreeOption) => {
    if (readOnly || revealed) {
      if (drone) droneSound.enter(drone.pitches);
      player.strike(parsePitch(option.pitch), { seconds: TAP_SECONDS, release: TAP_RELEASE });
      return;
    }
    if (given.length < task.accept.length) setAnswer(task.id, { values: [...given, option.value] });
  };
  const undo = () => {
    if (readOnly || given.length === 0) return;
    setAnswer(task.id, { values: given.slice(0, -1) });
  };

  // Tastenkürzel: immer die aktuelle Fassung, ohne den Hörer neu anzumelden.
  const keys = useRef({ press, undo });
  keys.current = { press, undo };
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (!shortcutAllowed(event) || event.repeat) return;
      if (event.key === 'Backspace') {
        event.preventDefault();
        keys.current.undo();
        return;
      }
      const option = task.options.find((entry) => entry.value === event.key);
      if (!option) return;
      event.preventDefault();
      keys.current.press(option);
    };
    globalThis.addEventListener('keydown', down);
    return () => globalThis.removeEventListener('keydown', down);
  }, [task]);

  const chosen = !many ? given[0] : undefined;
  const choiceClass = (value: string) => {
    if (many || !revealed) return 'choice';
    if (value === task.accept[0]) return chosen === value ? 'choice is-selected is-right' : 'choice is-solution';
    return chosen === value ? 'choice is-selected is-wrong' : 'choice';
  };

  const keyboard = task.layout === 'keys';
  // Ohne erniedrigte und erhöhte Stufe bleibt die obere Reihe leer: dann nur eine.
  const twoRows = keyboard && task.options.some((option) => KEY_PLACES[option.value]?.row === 'upper');
  const placeOf = (value: string) => {
    const place = KEY_PLACES[value];
    if (!place) return undefined;
    return { gridColumn: `${place.column} / span 2`, gridRow: twoRows && place.row === 'lower' ? '2' : '1' };
  };

  return (
    <div class="degree-task">
      {many && (
        <div class="degree-slots" style={{ '--count': String(task.accept.length) }}>
          {task.accept.map((correct, index) => {
            const value = given[index];
            const state = revealed
              ? value === correct
                ? 'is-right'
                : 'is-wrong'
              : index === given.length
                ? 'is-next'
                : '';
            return (
              <span key={index} class={`degree-slot ${state}`}>
                <span class="degree-slot-given">{value !== undefined && <OptionLabel label={labelOf(value)} />}</span>
                {revealed && value !== correct && (
                  <span class="degree-slot-correct">
                    <OptionLabel label={labelOf(correct)} />
                  </span>
                )}
              </span>
            );
          })}
          {!revealed && (
            <button
              type="button"
              class="degree-undo"
              onClick={undo}
              disabled={given.length === 0}
              aria-label="Letzten Ton zurücknehmen"
              title="Letzten Ton zurücknehmen"
            >
              ⌫
            </button>
          )}
        </div>
      )}

      <div class="field field-buttons">
        <div
          class={`button-grid degree-grid ${keyboard ? 'is-keys' : 'is-row'}`}
          role="group"
          aria-label="Stufen"
          style={keyboard ? undefined : { '--count': String(task.options.length) }}
        >
          {task.options.map((option) => (
            <button
              key={option.value}
              type="button"
              class={choiceClass(option.value)}
              style={keyboard ? placeOf(option.value) : undefined}
              aria-label={spokenLabel(option.label)}
              onClick={() => press(option)}
            >
              <OptionLabel label={option.label} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
