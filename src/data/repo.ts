/*
 * Toutes les opérations qui modifient la base.
 * Chaque opération est une transaction : elle réussit en entier ou ne change rien.
 */
import type { AppData } from '../domain/backup';
import { itemsForCards } from '../domain/cards';
import { toDayKey } from '../domain/dates';
import { defaultSettings } from '../domain/settings';
import { review } from '../domain/sm2';
import { SUBJECTS } from '../domain/subjects';
import type {
  Card,
  CardContent,
  Chapter,
  Course,
  DayKey,
  Grade,
  Item,
  QuizResult,
  Schedule,
  Settings,
  SubjectId,
} from '../domain/types';
import type { RevisionDb } from './db';

const SETTINGS = 'reglages';
const DRAFT = 'brouillon';

const newId = () => crypto.randomUUID();

/** Au premier lancement : crée les quatre matières et les réglages. Ensuite : un peu de ménage. */
export async function prepare(db: RevisionDb, now = Date.now()): Promise<void> {
  const today = toDayKey(new Date(now));
  await db.transaction('rw', db.subjects, db.values, db.journal, async () => {
    const known = new Set(await db.subjects.toCollection().primaryKeys());
    await db.subjects.bulkAdd(
      SUBJECTS.filter(({ id }) => !known.has(id)).map(({ id }) => ({
        id,
        examDate: null,
        examSince: null,
      })),
    );
    if (!(await db.values.get(SETTINGS))) {
      await db.values.put({ key: SETTINGS, value: defaultSettings(now) });
    }
    // Le journal ne sert que pour la journée en cours.
    await db.journal.where('date').below(today).delete();
  });
}

/* Réglages et brouillon ------------------------------------------------ */

export async function getSettings(db: RevisionDb): Promise<Settings | undefined> {
  const saved = await db.values.get(SETTINGS);
  return saved && { ...defaultSettings(Date.now()), ...(saved.value as Partial<Settings>) };
}

export async function updateSettings(db: RevisionDb, patch: Partial<Settings>): Promise<void> {
  await db.transaction('rw', db.values, async () => {
    const current = (await getSettings(db)) ?? defaultSettings(Date.now());
    await db.values.put({ key: SETTINGS, value: { ...current, ...patch } });
  });
}

export async function getDraft<T>(db: RevisionDb): Promise<T | undefined> {
  return (await db.values.get(DRAFT))?.value as T | undefined;
}

export async function saveDraft(db: RevisionDb, draft: unknown): Promise<void> {
  await db.values.put({ key: DRAFT, value: draft });
}

export async function clearDraft(db: RevisionDb): Promise<void> {
  await db.values.delete(DRAFT);
}

/* Chapitres, cours et contrôles --------------------------------------- */

export async function addChapter(
  db: RevisionDb,
  subjectId: SubjectId,
  name: string,
): Promise<Chapter> {
  const chapter: Chapter = {
    id: newId(),
    subjectId,
    name: name.trim(),
    examMode: false,
    createdAt: Date.now(),
  };
  await db.chapters.add(chapter);
  return chapter;
}

export async function renameChapter(db: RevisionDb, id: string, name: string): Promise<void> {
  await db.chapters.update(id, { name: name.trim() });
}

/** Supprime un chapitre avec ses cours, ses fiches et leurs révisions. */
export async function deleteChapter(db: RevisionDb, id: string): Promise<void> {
  await db.transaction('rw', [db.chapters, db.courses, db.cards, db.items, db.quizzes], async () => {
    await db.courses.where('chapterId').equals(id).delete();
    await db.cards.where('chapterId').equals(id).delete();
    await db.items.where('chapterId').equals(id).delete();
    await db.quizzes.filter((quiz) => quiz.chapterIds.every((c) => c === id)).delete();
    await db.chapters.delete(id);
  });
}

/** Change la date du contrôle. La répartition repart alors d'aujourd'hui. */
export async function setExamDate(
  db: RevisionDb,
  subjectId: SubjectId,
  date: DayKey | null,
  today: DayKey,
): Promise<void> {
  await db.transaction('rw', db.subjects, db.chapters, async () => {
    const previous = await db.subjects.get(subjectId);
    await db.subjects.put({ id: subjectId, examDate: date, examSince: date ? today : null });
    // Un nouveau contrôle après un contrôle passé : le programme est à choisir de nouveau.
    const isOver = previous?.examDate != null && previous.examDate < today;
    if (date === null || isOver) {
      await db.chapters.where('subjectId').equals(subjectId).modify({ examMode: false });
    }
  });
}

export async function setExamMode(
  db: RevisionDb,
  chapterId: string,
  examMode: boolean,
): Promise<void> {
  await db.chapters.update(chapterId, { examMode });
}

export async function addCourse(
  db: RevisionDb,
  chapterId: string,
  text: string,
  title: string,
): Promise<Course> {
  const course: Course = { id: newId(), chapterId, title, text, createdAt: Date.now() };
  await db.courses.add(course);
  return course;
}

export async function updateCourse(
  db: RevisionDb,
  id: string,
  patch: Pick<Course, 'title' | 'text'>,
): Promise<void> {
  await db.courses.update(id, patch);
}

export async function deleteCourse(db: RevisionDb, id: string): Promise<void> {
  await db.courses.delete(id);
}

/* Fiches --------------------------------------------------------------- */

export async function addCards(
  db: RevisionDb,
  chapter: Pick<Chapter, 'id' | 'subjectId'>,
  contents: readonly CardContent[],
): Promise<Card[]> {
  return db.transaction('rw', db.cards, db.items, async () => {
    const now = Date.now();
    const cards = contents.map(
      (content, index): Card => ({
        ...content,
        id: newId(),
        subjectId: chapter.subjectId,
        chapterId: chapter.id,
        // Une milliseconde d'écart : les listes gardent ainsi l'ordre du cours.
        createdAt: now + index,
        updatedAt: now,
      }),
    );
    const items = itemsForCards(cards, now * 1000);
    await db.cards.bulkAdd(cards);
    await db.items.bulkAdd(items);
    return cards;
  });
}

export interface Deck {
  subjectId: SubjectId;
  /** Chapitre existant, ou null pour en créer un avec le nom `newChapter`. */
  chapterId: string | null;
  newChapter: string;
  /** Texte du cours à garder avec le chapitre ; vide s'il est déjà enregistré. */
  course: string;
  courseTitle: string;
  contents: readonly CardContent[];
}

/** Enregistre en une fois le chapitre, le cours et les fiches proposées par Claude. */
export async function saveDeck(db: RevisionDb, deck: Deck): Promise<string> {
  const tables = [db.chapters, db.courses, db.cards, db.items, db.values];
  return db.transaction('rw', tables, async () => {
    const known = deck.chapterId ? await db.chapters.get(deck.chapterId) : undefined;
    const chapter = known ?? (await addChapter(db, deck.subjectId, deck.newChapter));
    if (deck.course.trim()) await addCourse(db, chapter.id, deck.course.trim(), deck.courseTitle);
    await addCards(db, chapter, deck.contents);
    await clearDraft(db);
    return chapter.id;
  });
}

/** Corrige une fiche sans perdre ses révisions. Son type ne change pas. */
export async function updateCard(
  db: RevisionDb,
  id: string,
  content: CardContent,
): Promise<void> {
  const { type: _type, ...changes } = content;
  await db.cards.update(id, { ...changes, updatedAt: Date.now() });
}

export async function deleteCard(db: RevisionDb, id: string): Promise<void> {
  await db.transaction('rw', db.cards, db.items, async () => {
    await db.items.where('cardId').equals(id).delete();
    await db.cards.delete(id);
  });
}

/* Révisions ------------------------------------------------------------ */

function scheduleOf(item: Item): Schedule {
  const { ease, interval, reps, lapses, due, firstSeen, lastSeen } = item;
  return { ease, interval, reps, lapses, due, firstSeen, lastSeen };
}

/** Enregistre une réponse. Renvoie le numéro à donner à undoReview, ou null si la carte n'existe plus. */
export async function recordReview(
  db: RevisionDb,
  itemId: string,
  grade: Grade,
  today: DayKey,
  now = Date.now(),
): Promise<number | null> {
  return db.transaction('rw', db.items, db.journal, db.days, async () => {
    const item = await db.items.get(itemId);
    if (!item) return null;
    const before = scheduleOf(item);
    await db.items.update(itemId, review(before, grade, today));
    const day = (await db.days.get(today)) ?? { date: today, reviews: 0, correct: 0 };
    await db.days.put({
      date: today,
      reviews: day.reviews + 1,
      correct: day.correct + (grade === 'again' ? 0 : 1),
    });
    return db.journal.add({ date: today, itemId, grade, before, at: now });
  });
}

/** Annule la dernière réponse : la carte et la journée redeviennent comme avant. */
export async function undoReview(db: RevisionDb, journalId: number): Promise<void> {
  await db.transaction('rw', db.items, db.journal, db.days, async () => {
    const entry = await db.journal.get(journalId);
    if (!entry) return;
    await db.items.update(entry.itemId, entry.before);
    await db.journal.delete(journalId);
    const day = await db.days.get(entry.date);
    if (!day) return;
    if (day.reviews <= 1) await db.days.delete(entry.date);
    else {
      await db.days.put({
        date: day.date,
        reviews: day.reviews - 1,
        correct: day.correct - (entry.grade === 'again' ? 0 : 1),
      });
    }
  });
}

export async function addQuiz(db: RevisionDb, result: Omit<QuizResult, 'id'>): Promise<void> {
  await db.quizzes.add({ ...result, id: newId() });
}

/* Sauvegarde ----------------------------------------------------------- */

export async function readAll(db: RevisionDb): Promise<AppData> {
  return db.transaction('r', db.tables, async () => ({
    subjects: await db.subjects.toArray(),
    chapters: await db.chapters.toArray(),
    courses: await db.courses.toArray(),
    cards: await db.cards.toArray(),
    items: await db.items.toArray(),
    journal: (await db.journal.toArray()).map(({ id: _id, ...entry }) => entry),
    days: await db.days.toArray(),
    quizzes: await db.quizzes.toArray(),
    settings: (await getSettings(db)) ?? defaultSettings(Date.now()),
  }));
}

/** Remplace toutes les données par celles d'une sauvegarde déjà vérifiée. */
export async function replaceAll(db: RevisionDb, data: AppData): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const table of db.tables) await table.clear();
    await db.subjects.bulkPut(data.subjects);
    await db.chapters.bulkPut(data.chapters);
    await db.courses.bulkPut(data.courses);
    await db.cards.bulkPut(data.cards);
    await db.items.bulkPut(data.items);
    await db.journal.bulkAdd(data.journal);
    await db.days.bulkPut(data.days);
    await db.quizzes.bulkPut(data.quizzes);
    await db.values.put({ key: SETTINGS, value: data.settings });
  });
}
