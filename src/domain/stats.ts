import { addDays, dayNumber } from './dates';
import { stageOf } from './sm2';
import type { DayKey, DayStat, Item } from './types';

export interface Streak {
  count: number;
  /** Faux tant que rien n'a été révisé aujourd'hui : la série n'est pas perdue pour autant. */
  doneToday: boolean;
}

export function streakOf(days: readonly DayStat[], today: DayKey): Streak {
  const active = new Set(days.filter((day) => day.reviews > 0).map((day) => day.date));
  const doneToday = active.has(today);
  let count = 0;
  let day = doneToday ? today : addDays(today, -1);
  while (active.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return { count, doneToday };
}

export interface WeekDay {
  date: DayKey;
  letter: string;
  active: boolean;
  isToday: boolean;
  isFuture: boolean;
}

/** La semaine en cours, du lundi au dimanche. */
export function weekOf(days: readonly DayStat[], today: DayKey): WeekDay[] {
  const active = new Set(days.filter((day) => day.reviews > 0).map((day) => day.date));
  // Le 1er janvier 1970 était un jeudi : ce calcul donne 0 pour un lundi.
  const weekday = (((dayNumber(today) + 3) % 7) + 7) % 7;
  const monday = addDays(today, -weekday);
  return ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((letter, index) => {
    const date = addDays(monday, index);
    return {
      date,
      letter,
      active: active.has(date),
      isToday: date === today,
      isFuture: date > today,
    };
  });
}

export interface Progress {
  total: number;
  learned: number;
  learning: number;
  fresh: number;
  /** Part des cartes acquises, en pourcentage entier. */
  percent: number;
}

export function progressOf(items: readonly Item[]): Progress {
  let learned = 0;
  let learning = 0;
  for (const item of items) {
    const stage = stageOf(item);
    if (stage === 'acquise') learned++;
    else if (stage === 'en-cours') learning++;
  }
  const total = items.length;
  return {
    total,
    learned,
    learning,
    fresh: total - learned - learning,
    percent: total === 0 ? 0 : Math.floor((learned / total) * 100),
  };
}
