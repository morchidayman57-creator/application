import type { CardContent, SubjectId } from '../domain/types';
import { plural } from '../domain/words';

/** Une fiche proposée par Claude, avant enregistrement. */
export interface DraftCard {
  id: string;
  content: CardContent;
  selected: boolean;
  /** Une fiche semblable existe déjà dans le chapitre. */
  duplicate: boolean;
}

/**
 * La création de fiches en cours. Elle est enregistrée au fur et à mesure : iOS peut fermer
 * l'appli pendant que l'on est dans Claude, et rien ne doit être perdu.
 */
export interface Draft {
  step: 'cours' | 'claude' | 'apercu';
  subjectId: SubjectId | null;
  /** null : un nouveau chapitre sera créé avec le nom `newChapter`. */
  chapterId: string | null;
  newChapter: string;
  course: string;
  /** Cours déjà enregistré dans l'appli, à ne pas ajouter une deuxième fois. */
  courseId: string | null;
  reply: string;
  cards: DraftCard[];
  /** La réponse de Claude était coupée. */
  incomplete: boolean;
  /** L'appli a réparé des erreurs d'écriture dans la réponse. */
  repaired: boolean;
}

export const EMPTY_DRAFT: Draft = {
  step: 'cours',
  subjectId: null,
  chapterId: null,
  newChapter: '',
  course: '',
  courseId: null,
  reply: '',
  cards: [],
  incomplete: false,
  repaired: false,
};

export function isDraftEmpty(draft: Draft): boolean {
  return !draft.course.trim() && !draft.reply.trim() && draft.cards.length === 0;
}

/** Où en est la création : « 12 fiches à vérifier ». */
export function draftStatus(draft: Draft): string {
  if (draft.step === 'apercu') return `${plural(draft.cards.length, 'fiche')} à vérifier`;
  return draft.step === 'claude' ? 'Réponse de Claude à coller' : 'Cours à envoyer à Claude';
}
