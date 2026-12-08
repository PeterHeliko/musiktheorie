/**
 * Tonleiterstufen hören: Stufen, Lage, Beschriftung und Bordun.
 */

import { describe, expect, it } from 'vitest';
import type { DegreeTask } from '../content/schema';
import { midi, parsePitch, type Pitch } from '../music/theory';
import { scoreTask } from '../scoring';
import { withShown } from '../ui/FilterFields';
import { makeRng } from './rng';
import { syllableOf, tonleiterstufenHoeren as generator } from './tonleiterstufen-hoeren';
import type { FilterValues, Question } from './types';

const RUNS = 300;

function generate(filters: FilterValues = {}, count = RUNS): Question[] {
  const merged = { ...generator.defaults, ...filters };
  return Array.from({ length: count }, (_, i) => generator.generate(merged, makeRng(i * 2654435761 + 7)));
}

const taskOf = (question: Question) => question.task as DegreeTask;
/** Die Töne der Melodie, ohne das, was vor Beginn erklingt (das steht vorne). */
const notesOf = (question: Question): Pitch[] =>
  question.melody!.slice(-taskOf(question).accept.length).map((event) => event.pitches[0]);
const labels = (question: Question) => taskOf(question).options.map((option) => option.label).join(' ');

describe('Tonleiterstufen hören', () => {
  it('fragt nur die angekreuzten Stufen, und jede davon', () => {
    const questions = generate({ degrees: ['1', '3', '5'], length: 3 });
    const seen = new Set(questions.flatMap((question) => taskOf(question).accept));
    expect([...seen].sort()).toEqual(['1', '3', '5']);
    for (const question of questions) expect(taskOf(question).options.map((option) => option.value)).toEqual(['1', '3', '5']);
  });

  it('spielt so viele Töne, wie eingestellt, ohne denselben Ton zweimal hintereinander', () => {
    for (const length of [1, 4, 8]) {
      for (const question of generate({ length }, 100)) {
        const notes = notesOf(question);
        expect(taskOf(question).accept).toHaveLength(length);
        expect(question.melody).toHaveLength(length);
        notes.forEach((note, index) => index > 0 && expect(midi(note)).not.toBe(midi(notes[index - 1])));
      }
    }
  });

  it('legt jeden Ton auf seine Stufe über dem Grundton, im Tonumfang', () => {
    // C-Dur, Grundton c¹: Stufe → Halbtöne über c.
    const major: Record<string, number> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 };
    const spans = { oktave: [0, 12], 'um-grundton': [-7, 7], 'zwei-oktaven': [-12, 12] } as const;
    for (const [span, [low, high]] of Object.entries(spans)) {
      const questions = generate({ span, length: 4 }, 100);
      for (const question of questions) {
        taskOf(question).accept.forEach((degree, index) => {
          const above = midi(notesOf(question)[index]) - 60;
          expect(above).toBeGreaterThanOrEqual(low);
          expect(above).toBeLessThanOrEqual(high);
          expect(((above % 12) + 12) % 12).toBe(major[degree]);
        });
      }
      // Die Oktave des Grundtons ist wieder die 1, und sie kommt vor.
      const extremes = questions.flatMap((question) => notesOf(question).map((note) => midi(note) - 60));
      expect(Math.max(...extremes)).toBe(high === 7 ? 7 : 12);
    }
  });

  it('zählt in der eigenen Leiter: in a-Moll ist c die 3', () => {
    const [question] = generate({ scale: 'moll-natuerlich', fixedTonic: 'a', labels: 'namen' }, 1);
    expect(labels(question)).toBe('A H C D E F G');
    expect(question.context).toBe('a-Moll natürlich');
  });

  it('schreibt die Tonnamen, wie die Tonart sie schreibt', () => {
    expect(labels(generate({ fixedTonic: 'f', labels: 'namen' }, 1)[0])).toBe('F G A B C D E');
    expect(labels(generate({ fixedTonic: 'd', labels: 'namen' }, 1)[0])).toBe('D E Fis G A H Cis');
    // Bei gleich vielen Vorzeichen mit ♭: Ges-Dur statt Fis-Dur; Des-Dur statt Cis-Dur.
    expect(generate({ fixedTonic: 'fis' }, 1)[0].context).toBe('Ges-Dur');
    expect(generate({ fixedTonic: 'cis' }, 1)[0].context).toBe('Des-Dur');
    expect(generate({ fixedTonic: 'cis', scale: 'moll-harmonisch' }, 1)[0].context).toBe('cis-Moll harmonisch');
  });

  it('beginnt die Silben in Moll auf La und jede Kirchentonart auf ihrer', () => {
    const syllables = (scale: string) => labels(generate({ scale, labels: 'silben' }, 1)[0]);
    expect(syllables('dur')).toBe('Do Re Mi Fa So La Ti');
    expect(syllables('moll-natuerlich')).toBe('La Ti Do Re Mi Fa So');
    expect(syllables('moll-harmonisch')).toBe('La Ti Do Re Mi Fa Si');
    expect(syllables('moll-melodisch')).toBe('La Ti Do Re Mi Fi Si');
    expect(syllables('dorisch')).toBe('Re Mi Fa So La Ti Do');
    expect(syllables('phrygisch')).toBe('Mi Fa So La Ti Do Re');
    expect(syllables('lydisch')).toBe('Fa So La Ti Do Re Mi');
    expect(syllables('mixolydisch')).toBe('So La Ti Do Re Mi Fa');
    expect(syllables('lokrisch')).toBe('Ti Do Re Mi Fa So La');
    expect(syllableOf('dur', 1)).toBe('Do');
  });

  it('zählt chromatisch von Dur aus, auf zwei Reihen wie eine Klaviatur', () => {
    const [numbers] = generate({ scale: 'chromatisch' }, 1);
    expect(taskOf(numbers).layout).toBe('keys');
    expect(labels(numbers)).toBe('1 ♭2 2 ♭3 3 4 ♯4 5 ♭6 6 ♭7 7');
    expect(labels(generate({ scale: 'chromatisch', labels: 'silben' }, 1)[0])).toBe('Do Ra Re Ma Mi Fa Fi So Lo La Ta Ti');
    expect(labels(generate({ scale: 'chromatisch', labels: 'namen' }, 1)[0])).toBe('C Des D Es E F Fis G As A B H');
    expect(numbers.context).toBe('Grundton C, chromatisch');
    // Jeder der zwölf Töne kommt vor.
    const seen = new Set(generate({ scale: 'chromatisch', length: 4 }).flatMap((question) => taskOf(question).accept));
    expect(seen.size).toBe(12);
  });

  it('nimmt in einer Leiter nur die Stufen 1 bis 7, auch wenn chromatische angekreuzt sind', () => {
    const [mixed] = generate({ degrees: ['1', 'b3', '5'] }, 1);
    expect(taskOf(mixed).options.map((option) => option.value)).toEqual(['1', '5']);
    // Nur chromatische angekreuzt: dann alle sieben, wie die Einstellungen es zeigen.
    const [only] = generate({ degrees: ['b3', 'b7'] }, 1);
    expect(taskOf(only).options.map((option) => option.value)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    const shown = withShown(generator.filters, { ...generator.defaults, degrees: ['b3', 'b7'] });
    expect(shown.degrees).toEqual(['1', '2', 'b3', '3', '4', '5', '6', 'b7', '7']);
  });

  it('hält den festen Grundton und wechselt ihn sonst', () => {
    const fixed = new Set(generate({ fixedTonic: 'e' }, 50).map((question) => question.drone!.pitches.join(' ')));
    expect([...fixed]).toEqual(['e3 e4']);
    const changing = new Set(generate({ tonic: 'wechselnd' }).map((question) => question.drone!.pitches[0]));
    expect(changing.size).toBe(12);
  });

  it('legt den Bordun auf den Grundton und eine Oktave darunter, die Quinte dazwischen', () => {
    for (const question of generate({ tonic: 'wechselnd', droneSound: 'quinte' }, 100)) {
      const [low, fifth, high] = question.drone!.pitches.map((pitch) => midi(parsePitch(pitch)));
      expect(fifth - low).toBe(7);
      expect(high - low).toBe(12);
      // Der Grundton der Melodie liegt zwischen g und fis¹, der Bordun oben auf ihm.
      expect(high).toBeGreaterThanOrEqual(55);
      expect(high).toBeLessThanOrEqual(66);
      // Alle Töne bleiben in den Klaviersamples.
      for (const note of notesOf(question)) {
        expect(midi(note)).toBeGreaterThanOrEqual(36);
        expect(midi(note)).toBeLessThanOrEqual(84);
      }
    }
    expect(generate({}, 1)[0].drone).toEqual({ pitches: ['c3', 'c4'], mode: 'durchgehend' });
    expect(generate({ drone: 'beginn' }, 1)[0].drone!.mode).toBe('beginn');
  });

  it('spielt vor Beginn, was eingestellt ist; in Kirchentonarten keine Kadenz', () => {
    const [cadence] = generate({ prelude: 'kadenz', length: 2 }, 1);
    expect(cadence.melody!.length).toBeGreaterThan(2);
    expect(cadence.instruction).toContain('Kadenz');
    const [dorian] = generate({ prelude: 'kadenz', scale: 'dorisch' }, 1);
    expect(dorian.instruction).toContain('Tonleiter bis zur Quinte');
    expect(generate({}, 1)[0].melody).toHaveLength(1);
  });

  it('spielt auch, was vor Beginn erklingt, im eingestellten Tempo', () => {
    // Gleiche Aufgabe, zwei Tempi: in Schlägen gleich lang, also im Tempo.
    const beats = (tempo: number) =>
      generate({ prelude: 'kadenz', length: 2, tempo }, 1)[0].melody!.map((event) => event.quarters);
    expect(beats(60)).toEqual(beats(120));
    // Ein Akkord je Schlag, der letzte länger; dann ein Schlag Pause.
    expect(beats(90).slice(0, 5)).toEqual([1, 1, 1, 1.5, 1]);
    const [steps] = generate({ prelude: 'stufen', length: 1, tempo: 100 }, 1);
    expect(steps.melody!.slice(0, 8).map((event) => event.quarters)).toEqual(Array(8).fill(0.5));
  });

  it('zählt jeden Ton für sich', () => {
    const [question] = generate({ length: 3, degrees: ['1', '2', '3', '4', '5'] }, 1);
    const task = taskOf(question);
    const wrong = task.options.find((option) => option.value !== task.accept[1])!.value;
    const result = scoreTask(task, { values: [task.accept[0], wrong, task.accept[2]] });
    expect(result.earned).toBe(2);
    expect(result.possible).toBe(3);
    expect(result.details.map((detail) => detail.correct)).toEqual([true, false, true]);
    // Ein leerer Platz ist falsch.
    expect(scoreTask(task, { values: [task.accept[0]] }).earned).toBe(1);
  });
});
