/*
 * Les données de la base, disponibles dans tous les écrans.
 * Chaque liste est suivie en direct : dès qu'elle change, l'affichage se met à jour.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toDayKey } from '../domain/dates';
import { programOfToday, upcomingExams, type Exam, type Today } from '../domain/plan';
import type {
  Card,
  Chapter,
  Course,
  DayKey,
  DayStat,
  Item,
  JournalEntry,
  QuizResult,
  Settings,
  SubjectState,
} from '../domain/types';
import { db } from './db';
import { getSettings } from './repo';

export interface Store {
  today: DayKey;
  subjects: SubjectState[];
  /** Chapitres et fiches sont dans l'ordre de création, les cours du plus récent au plus ancien. */
  chapters: Chapter[];
  courses: Course[];
  cards: Card[];
  items: Item[];
  journal: JournalEntry[];
  days: DayStat[];
  quizzes: QuizResult[];
  settings: Settings;
  chapterById: ReadonlyMap<string, Chapter>;
  cardById: ReadonlyMap<string, Card>;
  itemById: ReadonlyMap<string, Item>;
  exams: Exam[];
  program: Today;
}

const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore doit être utilisé dans StoreProvider');
  return store;
}

/** La date du jour, remise à jour à minuit et à chaque retour dans l'appli. */
function useToday(): DayKey {
  const [today, setToday] = useState(() => toDayKey(new Date()));
  useEffect(() => {
    const refresh = () => setToday(toDayKey(new Date()));
    const timer = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);
  return today;
}

const byId = <T extends { id: string }>(list: readonly T[]) =>
  new Map(list.map((entry) => [entry.id, entry]));

export function StoreProvider({ children }: { children: ReactNode }) {
  const today = useToday();
  const subjects = useLiveQuery(() => db.subjects.toArray());
  const chapters = useLiveQuery(async () =>
    (await db.chapters.toArray()).sort((a, b) => a.createdAt - b.createdAt),
  );
  const courses = useLiveQuery(async () =>
    (await db.courses.toArray()).sort((a, b) => b.createdAt - a.createdAt),
  );
  const cards = useLiveQuery(async () =>
    (await db.cards.toArray()).sort((a, b) => a.createdAt - b.createdAt),
  );
  const items = useLiveQuery(() => db.items.orderBy('id').toArray());
  const journal = useLiveQuery(() => db.journal.toArray());
  const days = useLiveQuery(() => db.days.toArray());
  const quizzes = useLiveQuery(() => db.quizzes.orderBy('at').reverse().toArray());
  const settings = useLiveQuery(() => getSettings(db));

  const chapterById = useMemo(() => byId(chapters ?? []), [chapters]);
  const cardById = useMemo(() => byId(cards ?? []), [cards]);
  const itemById = useMemo(() => byId(items ?? []), [items]);

  const exams = useMemo(
    () => upcomingExams(subjects ?? [], chapters ?? [], today),
    [subjects, chapters, today],
  );
  const newPerDay = settings?.newPerDay;
  const program = useMemo(
    () =>
      items && journal && newPerDay !== undefined
        ? programOfToday({ items, journal, exams, newPerDay, today })
        : null,
    [items, journal, exams, newPerDay, today],
  );

  const store = useMemo<Store | null>(
    () =>
      subjects && chapters && courses && cards && items && journal && days && quizzes && settings && program
        ? {
            today,
            subjects,
            chapters,
            courses,
            cards,
            items,
            journal,
            days,
            quizzes,
            settings,
            chapterById,
            cardById,
            itemById,
            exams,
            program,
          }
        : null,
    [
      today, subjects, chapters, courses, cards, items, journal, days, quizzes, settings,
      chapterById, cardById, itemById, exams, program,
    ],
  );

  if (!store) return null;
  return <StoreContext value={store}>{children}</StoreContext>;
}
