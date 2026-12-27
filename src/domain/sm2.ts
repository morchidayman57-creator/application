/*
 * Répétition espacée SM-2.
 *
 * Principe : chaque bonne réponse éloigne la prochaine révision, chaque erreur la ramène
 * à demain. La vitesse d'éloignement dépend du « facteur de facilité » de la carte.
 *
 * Les quatre boutons correspondent aux notes 2, 3, 4 et 5 de l'algorithme d'origine.
 * Avec le SM-2 pur, « Difficile », « Bien » et « Facile » donneraient la même date lors des
 * deux premières révisions. On garde donc les intervalles d'origine pour « Bien »
 * (1 jour, 6 jours, puis intervalle × facilité) et on les raccourcit ou on les allonge
 * pour les deux autres boutons.
 */
import { addDays } from './dates';
import type { DayKey, Grade, Schedule } from './types';

export const START_EASE = 2.5;
export const MIN_EASE = 1.3;
export const MAX_INTERVAL = 365;

const QUALITY: Record<Grade, number> = { again: 2, hard: 3, good: 4, easy: 5 };

export function newSchedule(): Schedule {
  return {
    ease: START_EASE,
    interval: 0,
    reps: 0,
    lapses: 0,
    due: null,
    firstSeen: null,
    lastSeen: null,
  };
}

/** La formule de SM-2 : EF' = EF + (0,1 − (5 − q) × (0,08 + (5 − q) × 0,02)), au moins 1,3. */
export function nextEase(ease: number, grade: Grade): number {
  const gap = 5 - QUALITY[grade];
  const value = ease + (0.1 - gap * (0.08 + gap * 0.02));
  return Math.max(MIN_EASE, Math.round(value * 100) / 100);
}

function nextInterval(schedule: Schedule, grade: Exclude<Grade, 'again'>): number {
  const { reps, interval, ease } = schedule;
  if (reps === 0) return { hard: 1, good: 1, easy: 3 }[grade];
  if (reps === 1) return { hard: 3, good: 6, easy: 8 }[grade];

  const hard = Math.max(interval + 1, Math.round(interval * 1.2));
  if (grade === 'hard') return hard;
  const good = Math.max(hard + 1, Math.round(interval * ease));
  if (grade === 'good') return good;
  return Math.max(good + 1, Math.round(interval * ease * 1.3));
}

/** Vrai si la carte est revue avant la date prévue (entraînement libre ou contrôle proche). */
export function isEarly(schedule: Schedule, today: DayKey): boolean {
  return schedule.due !== null && schedule.due > today;
}

/**
 * Calcule le nouvel état d'une carte après une réponse.
 *
 * Cas particulier : une carte réussie avant sa date garde sa date prévue. S'entraîner plus
 * souvent ne repousse donc jamais une carte, alors qu'une erreur la ramène à demain.
 */
export function review(schedule: Schedule, grade: Grade, today: DayKey): Schedule {
  const firstSeen = schedule.firstSeen ?? today;

  if (grade === 'again') {
    return {
      ease: nextEase(schedule.ease, grade),
      interval: 1,
      reps: 0,
      lapses: schedule.lapses + 1,
      due: addDays(today, 1),
      firstSeen,
      lastSeen: today,
    };
  }

  if (isEarly(schedule, today)) return { ...schedule, lastSeen: today };

  const interval = Math.min(MAX_INTERVAL, nextInterval(schedule, grade));
  return {
    ease: nextEase(schedule.ease, grade),
    interval,
    reps: schedule.reps + 1,
    lapses: schedule.lapses,
    due: addDays(today, interval),
    firstSeen,
    lastSeen: today,
  };
}

export type Stage = 'nouvelle' | 'en-cours' | 'acquise';

/** À partir de 6 jours d'intervalle, la carte a été réussie au moins deux jours différents. */
export const LEARNED_INTERVAL = 6;

export function stageOf(schedule: Schedule): Stage {
  if (schedule.due === null) return 'nouvelle';
  return schedule.interval >= LEARNED_INTERVAL ? 'acquise' : 'en-cours';
}
