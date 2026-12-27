/*
 * Le fichier de sauvegarde : toutes les données de l'appli, en JSON.
 * À l'import, chaque champ est vérifié avant de toucher à quoi que ce soit.
 */
import { itemsForCards } from './cards';
import { isDayKey, toDayKey } from './dates';
import { MIN_EASE } from './sm2';
import { defaultSettings } from './settings';
import { isSubjectId, SUBJECTS } from './subjects';
import type {
  Card,
  CardType,
  Chapter,
  Course,
  DayStat,
  Grade,
  Item,
  JournalEntry,
  QuizResult,
  Schedule,
  Settings,
  SubjectState,
  Unit,
} from './types';

export const BACKUP_APP = 'mes-revisions';
export const BACKUP_VERSION = 1;

export interface AppData {
  subjects: SubjectState[];
  chapters: Chapter[];
  courses: Course[];
  cards: Card[];
  items: Item[];
  journal: JournalEntry[];
  days: DayStat[];
  quizzes: QuizResult[];
  settings: Settings;
}

export interface Backup {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: number;
  data: AppData;
}

export function createBackup(data: AppData, now: number): Backup {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now, data };
}

export function backupFileName(now: number): string {
  return `${BACKUP_APP}-${toDayKey(new Date(now))}.json`;
}

export type BackupReading = { ok: true; backup: Backup } | { ok: false; message: string };

export function readBackup(text: string): BackupReading {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return refuse('Ce fichier est abîmé ou n’est pas une sauvegarde.');
  }
  if (!isObject(raw) || raw.app !== BACKUP_APP) {
    return refuse('Ce fichier n’est pas une sauvegarde de Mes révisions.');
  }
  if (typeof raw.version !== 'number' || raw.version > BACKUP_VERSION) {
    return refuse(
      'Cette sauvegarde vient d’une version plus récente de l’appli. Ferme puis rouvre l’appli pour la mettre à jour, et réessaie.',
    );
  }
  try {
    const exportedAt = number(raw.exportedAt, 'date');
    return {
      ok: true,
      backup: {
        app: BACKUP_APP,
        version: BACKUP_VERSION,
        exportedAt,
        data: repair(readData(raw.data, 'données'), exportedAt),
      },
    };
  } catch (error) {
    if (!(error instanceof FormatError)) throw error;
    return refuse(`Ce fichier est abîmé (problème dans ${error.message}).`);
  }
}

function refuse(reason: string): BackupReading {
  return { ok: false, message: `${reason} Rien n’a été modifié.` };
}

/* ------------------------------------------------------------------ */
/* Lecture champ par champ                                             */

class FormatError extends Error {}

type Read<T> = (value: unknown, path: string) => T;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function check<T>(test: (value: unknown) => value is T): Read<T> {
  return (value, path) => {
    if (!test(value)) throw new FormatError(path);
    return value;
  };
}

const string = check((v): v is string => typeof v === 'string');
const boolean = check((v): v is boolean => typeof v === 'boolean');
const number = check((v): v is number => typeof v === 'number' && Number.isFinite(v));
const count = check((v): v is number => Number.isInteger(v) && (v as number) >= 0);
const day = check(isDayKey);
const subjectId = check(isSubjectId);

const oneOf = <T extends string>(...values: T[]) =>
  check((v): v is T => (values as unknown[]).includes(v));

const nullable =
  <T>(read: Read<T>): Read<T | null> =>
  (value, path) =>
    value === null ? null : read(value, path);

const list =
  <T>(read: Read<T>): Read<T[]> =>
  (value, path) => {
    if (!Array.isArray(value)) throw new FormatError(path);
    return value.map((entry, index) => read(entry, `${path} n° ${index + 1}`));
  };

/** Ne garde que les champs connus, et vérifie chacun d'eux. */
const object =
  <T extends object>(shape: { [K in keyof T]-?: Read<T[K]> }): Read<T> =>
  (value, path) => {
    if (!isObject(value)) throw new FormatError(path);
    const result = {} as T;
    for (const key of Object.keys(shape) as (keyof T & string)[]) {
      result[key] = shape[key](value[key], `${path}, champ « ${key} »`);
    }
    return result;
  };

const schedule: { [K in keyof Schedule]-?: Read<Schedule[K]> } = {
  ease: check((v): v is number => typeof v === 'number' && v >= MIN_EASE && v < 100),
  interval: count,
  reps: count,
  lapses: count,
  due: nullable(day),
  firstSeen: nullable(day),
  lastSeen: nullable(day),
};

const cardType = oneOf<CardType>(
  'formule',
  'definition',
  'methode',
  'exercice',
  'equation',
  'application',
  'vocabulaire',
  'conjugaison',
  'trou',
  'ecrit',
  'qcm',
);

const readData = object<AppData>({
  subjects: list(
    object<SubjectState>({ id: subjectId, examDate: nullable(day), examSince: nullable(day) }),
  ),
  chapters: list(
    object<Chapter>({
      id: string,
      subjectId,
      name: string,
      examMode: boolean,
      createdAt: number,
    }),
  ),
  courses: list(
    object<Course>({ id: string, chapterId: string, title: string, text: string, createdAt: number }),
  ),
  cards: list(
    object<Card>({
      id: string,
      subjectId,
      chapterId: string,
      type: cardType,
      question: string,
      answer: string,
      accepted: list(string),
      distractors: list(string),
      steps: list(string),
      units: list(object<Unit>({ symbol: string, quantity: string, unit: string })),
      hint: string,
      note: string,
      tense: string,
      person: string,
      createdAt: number,
      updatedAt: number,
    }),
  ),
  items: list(
    object<Item>({
      id: string,
      cardId: string,
      subjectId,
      chapterId: string,
      direction: oneOf('recto', 'verso'),
      order: number,
      ...schedule,
    }),
  ),
  journal: list(
    object<Omit<JournalEntry, 'id'>>({
      date: day,
      itemId: string,
      grade: oneOf<Grade>('again', 'hard', 'good', 'easy'),
      before: object<Schedule>(schedule),
      at: number,
    }),
  ),
  days: list(object<DayStat>({ date: day, reviews: count, correct: count })),
  quizzes: list(
    object<QuizResult>({
      id: string,
      at: number,
      date: day,
      subjectId: nullable(subjectId),
      chapterIds: list(string),
      total: count,
      correct: count,
    }),
  ),
  settings: object<Settings>({
    theme: oneOf('auto', 'clair', 'sombre'),
    newPerDay: count,
    spanishVoice: oneOf('es-ES', 'es-MX'),
    englishVoice: oneOf('en-GB', 'en-US'),
    firstUseAt: number,
    lastBackupAt: nullable(number),
    backupSnoozedOn: nullable(day),
  }),
});

/**
 * Remet les données en ordre : chaque fiche doit appartenir à un chapitre existant et avoir
 * ses révisions, et les quatre matières doivent toujours être présentes.
 */
function repair(data: AppData, exportedAt: number): AppData {
  const chapters = new Map(data.chapters.map((chapter) => [chapter.id, chapter]));
  const cards = data.cards.flatMap((card) => {
    const chapter = chapters.get(card.chapterId);
    return chapter ? [{ ...card, subjectId: chapter.subjectId }] : [];
  });

  const saved = new Map(data.items.map((item) => [item.id, item]));
  let lastOrder = data.items.reduce((max, item) => Math.max(max, item.order), 0);
  const items = cards.flatMap((card) =>
    itemsForCards([card], 0).map((fresh): Item => {
      const known = saved.get(fresh.id);
      return known
        ? { ...known, cardId: card.id, subjectId: card.subjectId, chapterId: card.chapterId }
        : { ...fresh, order: ++lastOrder };
    }),
  );
  const itemIds = new Set(items.map((item) => item.id));

  return {
    subjects: SUBJECTS.map(
      ({ id }) =>
        data.subjects.find((subject) => subject.id === id) ?? {
          id,
          examDate: null,
          examSince: null,
        },
    ),
    chapters: data.chapters,
    courses: data.courses.filter((course) => chapters.has(course.chapterId)),
    cards,
    items,
    journal: data.journal.filter((entry) => itemIds.has(entry.itemId)),
    days: data.days,
    quizzes: data.quizzes,
    settings: {
      ...defaultSettings(exportedAt),
      ...data.settings,
      // Après une restauration, la dernière sauvegarde est justement ce fichier.
      lastBackupAt: exportedAt,
      backupSnoozedOn: null,
    },
  };
}
