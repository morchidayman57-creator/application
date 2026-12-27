/*
 * La base IndexedDB : tout est enregistré sur l'iPhone, rien n'est envoyé ailleurs.
 */
import Dexie, { type Table } from 'dexie';
import type {
  Card,
  Chapter,
  Course,
  DayKey,
  DayStat,
  Item,
  JournalEntry,
  QuizResult,
  SubjectId,
  SubjectState,
} from '../domain/types';

export class RevisionDb extends Dexie {
  declare subjects: Table<SubjectState, SubjectId>;
  declare chapters: Table<Chapter, string>;
  declare courses: Table<Course, string>;
  declare cards: Table<Card, string>;
  declare items: Table<Item, string>;
  declare journal: Table<JournalEntry, number>;
  declare days: Table<DayStat, DayKey>;
  declare quizzes: Table<QuizResult, string>;
  /** Les réglages et le brouillon en cours. */
  declare values: Table<{ key: string; value: unknown }, string>;

  constructor(name = 'mes-revisions') {
    super(name);
    this.version(1).stores({
      subjects: 'id',
      chapters: 'id, subjectId',
      courses: 'id, chapterId',
      cards: 'id, chapterId',
      items: 'id, cardId, chapterId',
      journal: '++id, date',
      days: 'date',
      quizzes: 'id, at',
      values: 'key',
    });
  }
}

export const db = new RevisionDb();
