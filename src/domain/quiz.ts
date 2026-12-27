import type { CardContent, DayKey, Schedule } from './types';

export type Random = () => number;

/**
 * Plus une question a été ratée, plus elle a de chances d'être posée.
 * Les questions jamais vues et celles dont la date est arrivée sont aussi favorisées.
 */
export function questionWeight(schedule: Schedule, today: DayKey): number {
  let weight = 1 + 3 * Math.min(schedule.lapses, 5);
  if (schedule.due === null) weight += 3;
  else if (schedule.due <= today) weight += 4;
  return weight;
}

/** Tirage au sort sans remise, pondéré (méthode d'Efraimidis et Spirakis). */
export function pickQuestions<T extends Schedule>(
  items: readonly T[],
  count: number,
  today: DayKey,
  random: Random = Math.random,
): T[] {
  return items
    .map((item) => ({ item, key: Math.pow(random(), 1 / questionWeight(item, today)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, count)
    .map(({ item }) => item);
}

export interface Choice {
  text: string;
  correct: boolean;
}

export function shuffledChoices(card: CardContent, random: Random = Math.random): Choice[] {
  return shuffle(
    [
      { text: card.answer, correct: true },
      ...card.distractors.map((text) => ({ text, correct: false })),
    ],
    random,
  );
}

export function shuffle<T>(values: readonly T[], random: Random = Math.random): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
