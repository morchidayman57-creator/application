/*
 * Le programme de la journée.
 *
 * Il réunit trois choses :
 *   1. les cartes dont la date de révision est arrivée (SM-2) ;
 *   2. la part du jour des chapitres en mode « Contrôle bientôt » ;
 *   3. quelques nouvelles cartes des autres chapitres.
 *
 * Mode « Contrôle bientôt » : les jours restants sont coupés en deux périodes.
 *   - La découverte : les cartes jamais vues sont réparties également sur ces jours.
 *   - Le dernier tour (5 jours au plus, juste avant le contrôle) : chaque carte du
 *     programme est revue une fois, toujours en parts égales.
 * La part du jour est recalculée chaque matin. Un jour manqué est donc rattrapé sur les
 * jours suivants, sans tout reporter sur la veille du contrôle.
 */
import { addDays, daysBetween } from './dates';
import { review } from './sm2';
import type { Chapter, DayKey, Item, JournalEntry, SubjectId, SubjectState } from './types';

/**
 * Avant un contrôle, on découvre au moins ce nombre de cartes par jour, tant qu'il en reste.
 * Petit, il étale bien les cartes ; à 1, un court chapitre serait découvert trop tard.
 */
export const MIN_NEW_PER_DAY_BEFORE_EXAM = 2;

export interface Exam {
  subjectId: SubjectId;
  date: DayKey;
  since: DayKey;
  chapterIds: string[];
}

/** Les contrôles à venir (ou du jour) qui ont une date, du plus proche au plus lointain. */
export function upcomingExams(
  subjects: readonly SubjectState[],
  chapters: readonly Chapter[],
  today: DayKey,
): Exam[] {
  return subjects
    .flatMap((subject): Exam[] => {
      if (!subject.examDate || subject.examDate < today) return [];
      const since = subject.examSince ?? today;
      return [
        {
          subjectId: subject.id,
          date: subject.examDate,
          since: since > today ? today : since,
          chapterIds: chapters
            .filter((chapter) => chapter.subjectId === subject.id && chapter.examMode)
            .map((chapter) => chapter.id),
        },
      ];
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

const LAST_ROUND_MAX = 5;

/**
 * Premier jour du « dernier tour ».
 * Tant qu'il reste des cartes à découvrir, il occupe un tiers du temps disponible.
 * Quand tout a déjà été vu, il commence dès que possible, pour mieux étaler les cartes.
 */
export function lastRoundStart(
  exam: Pick<Exam, 'date' | 'since'>,
  somethingNew: boolean,
): DayKey {
  const total = Math.max(1, daysBetween(exam.since, exam.date));
  const wanted = somethingNew ? Math.max(1, Math.floor(total / 3)) : total;
  return addDays(exam.date, -Math.min(LAST_ROUND_MAX, wanted));
}

/** Les cartes à ajouter aujourd'hui pour un contrôle, en plus de celles dont la date est arrivée. */
function examShare(items: readonly Item[], exam: Exam, today: DayKey): Item[] {
  const daysLeft = daysBetween(today, exam.date);
  if (daysLeft < 1) return [];

  const inExam = new Set(exam.chapterIds);
  const mine = items.filter((item) => inExam.has(item.chapterId));
  const fresh = mine.filter((item) => item.due === null).sort(byOrder);
  const roundStart = lastRoundStart(exam, fresh.length > 0);

  if (today < roundStart) {
    const days = daysBetween(today, roundStart);
    const perDay = Math.max(
      Math.min(MIN_NEW_PER_DAY_BEFORE_EXAM, fresh.length),
      Math.ceil(fresh.length / days),
    );
    return fresh.slice(0, perDay);
  }

  // Dernier tour : ce qui n'a pas encore été revu depuis son début.
  const toSee = mine.filter((item) => item.lastSeen === null || item.lastSeen < roundStart);
  const alreadyDue = toSee.filter((item) => item.due !== null && item.due <= today);
  // Ces cartes ne reviendraient qu'après le contrôle : c'est à nous de les avancer.
  const tooLate = toSee
    .filter((item) => item.due !== null && item.due >= exam.date)
    .sort(weakestFirst);
  const perDay = Math.ceil(toSee.length / daysLeft);
  return [...fresh, ...tooLate].slice(0, Math.max(0, perDay - alreadyDue.length));
}

function byOrder(a: Item, b: Item): number {
  return a.order - b.order;
}

function weakestFirst(a: Item, b: Item): number {
  return b.lapses - a.lapses || a.ease - b.ease || a.interval - b.interval || a.order - b.order;
}

export interface PlanInput {
  /** L'état des cartes au début de la journée (voir atStartOfDay). */
  items: readonly Item[];
  exams: readonly Exam[];
  newPerDay: number;
  today: DayKey;
}

/** Le programme complet de la journée, dans l'ordre de passage. */
export function planDay({ items, exams, newPerDay, today }: PlanInput): Item[] {
  const due = items.filter((item) => item.due !== null && item.due <= today);
  const taken = new Set(due.map((item) => item.id));

  const extra: Item[] = [];
  for (const exam of exams) {
    for (const item of examShare(items, exam, today)) {
      if (taken.has(item.id)) continue;
      taken.add(item.id);
      extra.push(item);
    }
  }

  const examChapters = new Set(
    exams.filter((exam) => exam.date > today).flatMap((exam) => exam.chapterIds),
  );
  const freshFromExams = extra.filter((item) => item.due === null);
  const room = Math.max(0, newPerDay - freshFromExams.length);
  const fresh = [
    ...freshFromExams,
    ...pickFresh(
      items.filter((item) => item.due === null && !examChapters.has(item.chapterId)),
      items,
      room,
    ),
  ];

  const seen = [...due, ...extra.filter((item) => item.due !== null)];
  return keepSiblingsApart(weave(shuffleForDay(seen, today), fresh));
}

/**
 * Choisit les nouvelles cartes du jour en alternant les matières.
 * Le verso d'un mot attend que son recto ait été vu un autre jour.
 */
function pickFresh(candidates: readonly Item[], all: readonly Item[], count: number): Item[] {
  if (count <= 0) return [];
  const seenCards = new Set(
    all.filter((item) => item.direction === 'recto' && item.due !== null).map((i) => i.cardId),
  );
  const queues = new Map<SubjectId, Item[]>();
  for (const item of [...candidates].sort(byOrder)) {
    if (item.direction === 'verso' && !seenCards.has(item.cardId)) continue;
    const queue = queues.get(item.subjectId) ?? [];
    queue.push(item);
    queues.set(item.subjectId, queue);
  }

  const picked: Item[] = [];
  while (picked.length < count && queues.size > 0) {
    for (const [subjectId, queue] of queues) {
      const next = queue.shift();
      if (next && picked.length < count) picked.push(next);
      if (queue.length === 0) queues.delete(subjectId);
    }
  }
  return picked;
}

/** Mélange différent chaque jour, mais identique toute la journée. */
function shuffleForDay(items: readonly Item[], today: DayKey): Item[] {
  return items
    .map((item) => ({ item, key: hash(`${today}|${item.id}`) }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

/** Petit hachage FNV-1a : assez bon pour mélanger, et sans dépendance. */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

/** Répartit les nouvelles cartes régulièrement parmi les cartes déjà connues. */
function weave(known: readonly Item[], fresh: readonly Item[]): Item[] {
  if (known.length === 0) return [...fresh];
  if (fresh.length === 0) return [...known];
  const total = known.length + fresh.length;
  const result: Item[] = [];
  let k = 0;
  let f = 0;
  for (let i = 0; i < total; i++) {
    const freshWanted = Math.floor(((i + 1) * fresh.length) / total);
    if (f < freshWanted) result.push(fresh[f++]!);
    else if (k < known.length) result.push(known[k++]!);
    else result.push(fresh[f++]!);
  }
  return result;
}

const SIBLING_GAP = 5;

/** Évite de voir les deux sens d'un même mot à la suite. */
export function keepSiblingsApart<T extends { cardId: string }>(items: readonly T[]): T[] {
  const waiting = [...items];
  const result: T[] = [];
  while (waiting.length > 0) {
    const recent = new Set(result.slice(-SIBLING_GAP).map((item) => item.cardId));
    const index = waiting.findIndex((item) => !recent.has(item.cardId));
    result.push(...waiting.splice(Math.max(0, index), 1));
  }
  return result;
}

/**
 * Reconstitue l'état des cartes au début de la journée, grâce au journal du jour.
 * Le programme ne change ainsi pas pendant que l'on avance dedans.
 */
export function atStartOfDay(
  items: readonly Item[],
  journal: readonly JournalEntry[],
  today: DayKey,
): Item[] {
  const before = new Map<string, JournalEntry>();
  for (const entry of journal) {
    if (entry.date !== today) continue;
    const known = before.get(entry.itemId);
    if (!known || entry.at < known.at) before.set(entry.itemId, entry);
  }
  return items.map((item) => {
    const entry = before.get(item.id);
    return entry ? { ...item, ...entry.before } : item;
  });
}

export interface Today {
  /** Tout le programme du jour. */
  plan: Item[];
  /** Ce qu'il reste à faire, dans l'état actuel. */
  remaining: Item[];
  done: number;
}

export function programOfToday(
  input: Omit<PlanInput, 'items'> & {
    items: readonly Item[];
    journal: readonly JournalEntry[];
  },
): Today {
  const { items, journal, today } = input;
  const plan = planDay({ ...input, items: atStartOfDay(items, journal, today) });
  const current = new Map(items.map((item) => [item.id, item]));
  const remaining = plan
    .map((item) => current.get(item.id))
    .filter((item): item is Item => item !== undefined && item.lastSeen !== today);
  return { plan, remaining, done: plan.length - remaining.length };
}

export interface ForecastDay {
  date: DayKey;
  count: number;
}

/**
 * Prévoit le nombre de cartes par jour jusqu'à la veille d'un contrôle,
 * en supposant que tout est réussi avec « Bien ».
 */
export function forecastExam(items: readonly Item[], exam: Exam, today: DayKey): ForecastDay[] {
  const inExam = new Set(exam.chapterIds);
  const states = new Map(
    items.filter((item) => inExam.has(item.chapterId)).map((item) => [item.id, item]),
  );
  const days: ForecastDay[] = [];
  for (let date = today; date < exam.date; date = addDays(date, 1)) {
    const plan = planDay({ items: [...states.values()], exams: [exam], newPerDay: 0, today: date });
    days.push({ date, count: plan.length });
    for (const item of plan) states.set(item.id, { ...item, ...review(item, 'good', date) });
  }
  return days;
}
