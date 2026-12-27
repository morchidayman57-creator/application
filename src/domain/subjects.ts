import type { CardType, SubjectId, SubjectKind } from './types';

export interface SubjectInfo {
  id: SubjectId;
  name: string;
  kind: SubjectKind;
  /** Le petit signe affiché sur la pastille de la matière. */
  glyph: string;
  /** « Contrôle de maths », « Contrôle d'espagnol ». */
  examTitle: string;
  /** Pour les langues : son nom dans les phrases, et son code. */
  language?: string;
  lang?: 'es' | 'en';
}

export const SUBJECTS: readonly SubjectInfo[] = [
  { id: 'maths', name: 'Maths', kind: 'maths', glyph: 'π', examTitle: 'Contrôle de maths' },
  {
    id: 'physique-chimie',
    name: 'Physique-chimie',
    kind: 'sciences',
    glyph: 'H₂O',
    examTitle: 'Contrôle de physique-chimie',
  },
  {
    id: 'espagnol',
    name: 'Espagnol',
    kind: 'langue',
    glyph: 'ñ',
    examTitle: 'Contrôle d’espagnol',
    language: 'espagnol',
    lang: 'es',
  },
  {
    id: 'anglais',
    name: 'Anglais',
    kind: 'langue',
    glyph: 'th',
    examTitle: 'Contrôle d’anglais',
    language: 'anglais',
    lang: 'en',
  },
];

const BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));

export function subjectInfo(id: SubjectId): SubjectInfo {
  const info = BY_ID.get(id);
  if (!info) throw new Error(`Matière inconnue : ${id}`);
  return info;
}

export function isSubjectId(value: unknown): value is SubjectId {
  return typeof value === 'string' && BY_ID.has(value as SubjectId);
}

/** Les types de fiches proposés pour chaque famille de matières, dans l'ordre d'affichage. */
export const TYPES_BY_KIND: Record<SubjectKind, readonly CardType[]> = {
  maths: ['formule', 'definition', 'methode', 'exercice', 'qcm'],
  sciences: ['formule', 'definition', 'equation', 'application', 'methode', 'qcm'],
  langue: ['vocabulaire', 'conjugaison', 'trou', 'ecrit', 'definition', 'qcm'],
};

const TYPE_LABELS: Record<CardType, string> = {
  formule: 'Formule',
  definition: 'Définition',
  methode: 'Méthode',
  exercice: 'Exercice',
  equation: 'Équation chimique',
  application: 'Application numérique',
  vocabulaire: 'Vocabulaire',
  conjugaison: 'Conjugaison',
  trou: 'Phrase à trous',
  ecrit: 'Réponse à écrire',
  qcm: 'Question de QCM',
};

export function typeLabel(type: CardType, kind: SubjectKind): string {
  if (type === 'definition' && kind === 'langue') return 'Règle de grammaire';
  return TYPE_LABELS[type];
}

/** Les formules KaTeX ne concernent que les maths et la physique-chimie. */
export function usesLatex(kind: SubjectKind): boolean {
  return kind !== 'langue';
}
