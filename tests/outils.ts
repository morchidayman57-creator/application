import { emptyContent, itemsForCards } from '../src/domain/cards';
import { newSchedule } from '../src/domain/sm2';
import type { Card, CardContent, Item, Schedule, SubjectId } from '../src/domain/types';

export function content(patch: Partial<CardContent> = {}): CardContent {
  return { ...emptyContent(patch.type ?? 'definition'), question: 'Q', answer: 'R', ...patch };
}

export function card(id: string, patch: Partial<Card> = {}): Card {
  return {
    ...content(patch),
    id,
    subjectId: 'maths',
    chapterId: 'ch1',
    createdAt: 0,
    updatedAt: 0,
    ...patch,
  };
}

/** Une carte à réviser, avec un état choisi. */
export function item(id: string, patch: Partial<Item> = {}): Item {
  return {
    ...newSchedule(),
    id: `${id}:recto`,
    cardId: id,
    subjectId: 'maths' as SubjectId,
    chapterId: 'ch1',
    direction: 'recto',
    order: 0,
    ...patch,
  };
}

export function freshItems(count: number, patch: Partial<Card> = {}, prefix = 'c'): Item[] {
  return itemsForCards(
    Array.from({ length: count }, (_, i) => card(`${prefix}${i}`, patch)),
    0,
  );
}

export function seen(patch: Partial<Schedule>): Partial<Schedule> {
  return { firstSeen: '2026-01-01', lastSeen: '2026-01-01', reps: 2, interval: 6, ...patch };
}

/** Hasard reproductible, pour que les tests donnent toujours le même résultat. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
