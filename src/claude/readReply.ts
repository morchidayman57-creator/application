/*
 * Transforme la réponse de Claude en fiches, en vérifiant chaque champ.
 * Une fiche incomplète n'est pas jetée : elle est signalée dans l'aperçu, à compléter.
 */
import { BLANK, emptyContent, hasSteps } from '../domain/cards';
import { formatEquation, wrapBareLatex } from '../domain/formulas';
import { TYPES_BY_KIND, usesLatex } from '../domain/subjects';
import type { CardContent, CardType, SubjectKind, Unit } from '../domain/types';
import { JsonError, parseLenientJson } from './lenientJson';

export type Reply =
  | { ok: true; cards: CardContent[]; incomplete: boolean; repairs: number }
  | { ok: false; message: string };

const NOTHING_FOUND =
  'Je ne trouve pas de fiches dans ce texte. Dans Claude, touche le bouton « Copier » du bloc de code, puis colle ici toute la réponse.';

export function readReply(text: string, kind: SubjectKind): Reply {
  if (!text.trim()) return { ok: false, message: 'Colle d’abord la réponse de Claude.' };

  const cards: CardContent[] = [];
  let incomplete = false;
  let repairs = 0;
  let damaged = false;

  for (const source of jsonSources(text)) {
    const found = firstDeck(source, kind);
    if (found === 'illisible') damaged = true;
    if (typeof found === 'string') continue;
    cards.push(...found.cards);
    incomplete ||= found.incomplete;
    repairs += found.repairs;
  }

  if (cards.length === 0) {
    return {
      ok: false,
      message: damaged
        ? 'La réponse contient une erreur qui m’empêche de la lire. Demande à Claude : « Redonne-moi le JSON complet et valide », puis colle sa nouvelle réponse.'
        : NOTHING_FOUND,
    };
  }
  return { ok: true, cards, incomplete, repairs };
}

/** Les blocs de code s'il y en a, sinon tout le texte. */
function jsonSources(text: string): string[] {
  const blocks = [...text.matchAll(/```[^\n`]*\n([\s\S]*?)(?:```|$)/g)]
    .map((match) => match[1]!)
    .filter((block) => /[{[]/.test(block));
  return blocks.length > 0 ? blocks : [text];
}

const MAX_ATTEMPTS = 40;

/** Cherche le premier objet JSON qui contient des fiches. */
function firstDeck(
  source: string,
  kind: SubjectKind,
): { cards: CardContent[]; incomplete: boolean; repairs: number } | 'rien' | 'illisible' {
  let sawError = false;
  let attempts = 0;
  for (const match of source.matchAll(/[{[]/g)) {
    if (++attempts > MAX_ATTEMPTS) break;
    try {
      const parsed = parseLenientJson(source.slice(match.index), { latex: usesLatex(kind) });
      const cards = cardsFrom(parsed.value, kind);
      if (cards.length > 0) {
        return { cards, incomplete: parsed.incomplete, repairs: parsed.repairs };
      }
    } catch (error) {
      if (!(error instanceof JsonError)) throw error;
      sawError = true;
    }
  }
  return sawError && /fiches|qcm|question/i.test(source) ? 'illisible' : 'rien';
}

type Fields = Map<string, unknown>;

/** Lit les champs sans tenir compte des accents ni des majuscules : « Réponse » = « reponse ». */
function fieldsOf(value: unknown): Fields | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return new Map(Object.entries(value).map(([key, content]) => [simplify(key), content]));
}

function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/[\s-]+/g, '_');
}

function cardsFrom(value: unknown, kind: SubjectKind): CardContent[] {
  const read = (list: unknown, forced?: CardType) =>
    (Array.isArray(list) ? list : []).flatMap((entry) => {
      const fields = fieldsOf(entry);
      const card = fields && toCard(fields, kind, forced);
      return card ? [card] : [];
    });

  if (Array.isArray(value)) return read(value);
  const root = fieldsOf(value);
  if (!root) return [];
  return [...read(root.get('fiches')), ...read(root.get('qcm'), 'qcm')];
}

const TYPE_NAMES: Record<string, CardType> = {
  formule: 'formule',
  definition: 'definition',
  regle: 'definition',
  regle_de_grammaire: 'definition',
  methode: 'methode',
  exercice: 'exercice',
  equation: 'equation',
  equation_chimique: 'equation',
  application: 'application',
  application_numerique: 'application',
  vocabulaire: 'vocabulaire',
  conjugaison: 'conjugaison',
  trou: 'trou',
  phrase_a_trous: 'trou',
  texte_a_trous: 'trou',
  ecrit: 'ecrit',
  reponse_ecrite: 'ecrit',
  reponse_a_ecrire: 'ecrit',
  qcm: 'qcm',
};

function typeFor(fields: Fields, kind: SubjectKind): CardType {
  const named = TYPE_NAMES[simplify(asText(fields.get('type')))];
  const guessed = named ?? (fields.has('mauvaises_reponses') ? 'qcm' : 'definition');
  if (TYPES_BY_KIND[kind].includes(guessed)) return guessed;
  // Un exercice de physique est une application numérique, et inversement en maths.
  if (guessed === 'exercice' && kind === 'sciences') return 'application';
  if (guessed === 'application' && kind === 'maths') return 'exercice';
  return 'definition';
}

function toCard(fields: Fields, kind: SubjectKind, forced?: CardType): CardContent | null {
  const type = forced ?? typeFor(fields, kind);
  const latex = usesLatex(kind);
  const text = (...names: string[]) => {
    for (const name of names) {
      const value = clean(asText(fields.get(name)), latex);
      if (value) return value;
    }
    return '';
  };
  const list = (name: string) => {
    const value = fields.get(name);
    const values = Array.isArray(value) ? value : value === undefined || value === '' ? [] : [value];
    return values.map((entry) => clean(asText(entry), latex)).filter(Boolean);
  };

  const card: CardContent = {
    ...emptyContent(type),
    question: text('question', 'mot', 'verbe', 'phrase', 'titre', 'enonce'),
    answer: text('reponse', 'traduction', 'definition', 'resultat'),
    accepted: list('autres_reponses'),
    distractors: [],
    steps: hasSteps(type) ? list('etapes') : [],
    note: text('explication', 'exemple', 'remarque'),
    hint: text('indice'),
  };

  if (type === 'vocabulaire') {
    card.question = text('mot', 'question');
    card.answer = text('traduction', 'reponse');
    card.note = text('exemple', 'explication');
  } else if (type === 'conjugaison') {
    card.question = text('verbe', 'question');
    card.answer = text('reponse');
    card.tense = text('temps');
    card.person = text('personne');
  } else if (type === 'trou') {
    card.question = withBlank(text('phrase', 'question'), text('reponse'));
    card.answer = text('reponse');
    card.note = text('traduction', 'explication');
  } else if (type === 'formule') {
    card.units = unitsFrom(fields.get('unites'), latex);
  } else if (type === 'equation') {
    card.answer = formatEquation(card.answer);
  } else if (type === 'qcm') {
    card.answer = text('bonne_reponse', 'reponse');
    card.distractors = [...new Set(list('mauvaises_reponses'))].filter((d) => d !== card.answer);
  }

  const isEmpty = !card.question && !card.answer && card.steps.length === 0;
  return isEmpty ? null : card;
}

/** Repère le trou, même s'il est écrit avec des points ou un autre nombre de tirets. */
function withBlank(sentence: string, answer: string): string {
  const blank = /_{2,}|…|\.{3,}|\[\s*\]|\(\s*\)/;
  if (blank.test(sentence)) return sentence.replace(blank, BLANK);
  return answer && sentence.includes(answer) ? sentence.replace(answer, BLANK) : sentence;
}

function unitsFrom(value: unknown, latex: boolean): Unit[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const fields = fieldsOf(entry);
    if (!fields) return [];
    const read = (name: string) => clean(asText(fields.get(name)), latex);
    const unit = { symbol: read('symbole'), quantity: read('grandeur'), unit: read('unite') };
    return unit.symbol || unit.quantity || unit.unit ? [unit] : [];
  });
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value).replace('.', ',');
  return '';
}

function clean(value: string, latex: boolean): string {
  const text = value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return latex ? wrapBareLatex(text) : text;
}
