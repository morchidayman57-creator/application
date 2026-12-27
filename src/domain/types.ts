/** Date au format AAAA-MM-JJ, à l'heure locale de l'iPhone. */
export type DayKey = string;

export type SubjectId = 'maths' | 'physique-chimie' | 'espagnol' | 'anglais';

/** Une famille de matières partage les mêmes types de fiches. */
export type SubjectKind = 'maths' | 'sciences' | 'langue';

export type CardType =
  | 'formule'
  | 'definition'
  | 'methode'
  | 'exercice'
  | 'equation'
  | 'application'
  | 'vocabulaire'
  | 'conjugaison'
  | 'trou'
  | 'ecrit'
  | 'qcm';

/** Une ligne « symbole, grandeur, unité » sous une formule de physique-chimie. */
export interface Unit {
  symbol: string;
  quantity: string;
  unit: string;
}

/**
 * Le contenu d'une fiche. Tous les types partagent la même forme ;
 * les champs inutiles pour un type restent vides.
 */
export interface CardContent {
  type: CardType;
  /** Vocabulaire : mot étranger. Conjugaison : verbe. Trou : phrase avec « ___ ». */
  question: string;
  /** Vocabulaire : traduction française. QCM : la bonne réponse. */
  answer: string;
  /** Langues : autres réponses acceptées quand on écrit dans la langue étudiée. */
  accepted: string[];
  /** QCM : les mauvaises réponses. L'ordre est mélangé à l'affichage. */
  distractors: string[];
  /** Méthode ou correction détaillée, étape par étape. */
  steps: string[];
  units: Unit[];
  /** Indice affiché avec la question. */
  hint: string;
  /** Explication, exemple ou traduction, affichés avec la réponse. */
  note: string;
  /** Conjugaison : temps et personne. */
  tense: string;
  person: string;
}

export interface Card extends CardContent {
  id: string;
  subjectId: SubjectId;
  chapterId: string;
  createdAt: number;
  updatedAt: number;
}

/** L'état d'une matière. Son nom et sa couleur sont dans subjects.ts. */
export interface SubjectState {
  id: SubjectId;
  examDate: DayKey | null;
  /** Jour où la date de contrôle a été choisie : départ de la répartition. */
  examSince: DayKey | null;
}

export interface Chapter {
  id: string;
  subjectId: SubjectId;
  name: string;
  /** « Contrôle bientôt » : ce chapitre est au programme du prochain contrôle. */
  examMode: boolean;
  createdAt: number;
}

export interface Course {
  id: string;
  chapterId: string;
  title: string;
  text: string;
  createdAt: number;
}

/** « recto » : du mot étranger vers le français. « verso » : l'inverse. */
export type Direction = 'recto' | 'verso';

export type Grade = 'again' | 'hard' | 'good' | 'easy';

/** L'état de révision calculé par SM-2. */
export interface Schedule {
  /** Facteur de facilité : 2,5 au départ, jamais sous 1,3. */
  ease: number;
  /** Nombre de jours avant la prochaine révision. */
  interval: number;
  /** Nombre de réussites d'affilée. */
  reps: number;
  /** Nombre total de « À revoir ». */
  lapses: number;
  /** Date de la prochaine révision ; null pour une carte jamais vue. */
  due: DayKey | null;
  firstSeen: DayKey | null;
  lastSeen: DayKey | null;
}

/** Ce que l'on révise : une fiche, dans un sens donné. */
export interface Item extends Schedule {
  id: string;
  cardId: string;
  subjectId: SubjectId;
  chapterId: string;
  direction: Direction;
  /** Ordre d'arrivée, pour présenter les nouvelles cartes dans l'ordre du cours. */
  order: number;
}

/**
 * Les réponses du jour, avec l'état d'avant.
 * Sert à annuler une réponse et à garder un programme stable toute la journée.
 */
export interface JournalEntry {
  id?: number;
  date: DayKey;
  itemId: string;
  grade: Grade;
  before: Schedule;
  at: number;
}

/** Le bilan d'une journée, pour la série de jours. */
export interface DayStat {
  date: DayKey;
  reviews: number;
  correct: number;
}

export interface QuizResult {
  id: string;
  at: number;
  date: DayKey;
  subjectId: SubjectId | null;
  chapterIds: string[];
  total: number;
  correct: number;
}

export type Theme = 'auto' | 'clair' | 'sombre';
export type SpanishVoice = 'es-ES' | 'es-MX';
export type EnglishVoice = 'en-GB' | 'en-US';

export interface Settings {
  theme: Theme;
  newPerDay: number;
  spanishVoice: SpanishVoice;
  englishVoice: EnglishVoice;
  firstUseAt: number;
  lastBackupAt: number | null;
  /** Jour où l'on a répondu « Plus tard » au rappel de sauvegarde. */
  backupSnoozedOn: DayKey | null;
}
