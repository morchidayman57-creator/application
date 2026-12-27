import { describe, expect, it } from 'vitest';
import { addDays } from '../src/domain/dates';
import { MAX_INTERVAL, MIN_EASE, newSchedule, nextEase, review, stageOf } from '../src/domain/sm2';
import type { Grade, Schedule } from '../src/domain/types';

const DAY = '2026-12-27';

/** Révise toujours pile à la date prévue et renvoie la suite des états. */
function play(grades: Grade[], start: Schedule = newSchedule()): Schedule[] {
  const states: Schedule[] = [];
  let state = start;
  let day = state.due ?? DAY;
  for (const grade of grades) {
    state = review(state, grade, day);
    states.push(state);
    day = state.due!;
  }
  return states;
}

describe('SM-2', () => {
  it('« Bien » suit les intervalles d’origine : 1 jour, 6 jours, puis × facilité', () => {
    const states = play(['good', 'good', 'good', 'good', 'good']);
    expect(states.map((s) => s.interval)).toEqual([1, 6, 15, 38, 95]);
    expect(states.map((s) => s.ease)).toEqual([2.5, 2.5, 2.5, 2.5, 2.5]);
  });

  it('applique la formule du facteur de facilité', () => {
    expect(nextEase(2.5, 'again')).toBe(2.18);
    expect(nextEase(2.5, 'hard')).toBe(2.36);
    expect(nextEase(2.5, 'good')).toBe(2.5);
    expect(nextEase(2.5, 'easy')).toBe(2.6);
  });

  it('ne descend jamais sous 1,3', () => {
    const states = play(Array<Grade>(20).fill('again'));
    expect(states.at(-1)!.ease).toBe(MIN_EASE);
  });

  it('« À revoir » ramène la carte à demain et compte l’erreur', () => {
    const known = play(['good', 'good', 'good']).at(-1)!;
    const failed = review(known, 'again', known.due!);
    expect(failed).toMatchObject({ reps: 0, interval: 1, lapses: 1, due: addDays(known.due!, 1) });
  });

  it('après une erreur, la carte revient plus souvent qu’une carte jamais ratée', () => {
    const neverFailed = play(['good', 'good', 'good', 'good']).at(-1)!;
    const failedOnce = play(['good', 'again', 'good', 'good', 'good']).at(-1)!;
    expect(failedOnce.interval).toBeLessThan(neverFailed.interval);
  });

  it('les quatre boutons donnent toujours des dates dans le bon ordre', () => {
    let state = newSchedule();
    let day = DAY;
    for (let i = 0; i < 12; i++) {
      const [again, hard, good, easy] = (['again', 'hard', 'good', 'easy'] as const).map(
        (grade) => review(state, grade, day).interval,
      ) as [number, number, number, number];
      expect(again).toBeLessThanOrEqual(hard);
      expect(hard).toBeLessThanOrEqual(good);
      expect(good).toBeLessThan(easy + (good === MAX_INTERVAL ? 1 : 0));
      state = review(state, i % 3 === 0 ? 'hard' : 'good', day);
      day = state.due!;
    }
  });

  it('ne dépasse jamais un an', () => {
    const states = play(Array<Grade>(15).fill('easy'));
    expect(Math.max(...states.map((s) => s.interval))).toBe(MAX_INTERVAL);
  });

  it('réussir une carte en avance ne repousse pas sa date', () => {
    const known = play(['good', 'good']).at(-1)!;
    const early = addDays(known.due!, -3);
    expect(review(known, 'easy', early)).toEqual({ ...known, lastSeen: early });
  });

  it('rater une carte en avance la ramène à demain', () => {
    const known = play(['good', 'good']).at(-1)!;
    const early = addDays(known.due!, -3);
    expect(review(known, 'again', early).due).toBe(addDays(early, 1));
  });

  it('une carte révisée en retard repart de la date du jour', () => {
    const known = play(['good', 'good']).at(-1)!;
    const late = addDays(known.due!, 20);
    expect(review(known, 'good', late).due).toBe(addDays(late, 15));
  });

  it('classe les cartes en nouvelles, en cours et acquises', () => {
    const [first, second] = play(['good', 'good']);
    expect([newSchedule(), first!, second!].map(stageOf)).toEqual([
      'nouvelle',
      'en-cours',
      'acquise',
    ]);
  });
});
