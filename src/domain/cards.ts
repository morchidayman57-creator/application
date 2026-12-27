import { newSchedule } from './sm2';
import type { Card, CardContent, CardType, Direction, Item } from './types';

/** Repère de la partie à compléter dans une phrase à trous. */
export const BLANK = '___';

export function emptyContent(type: CardType): CardContent {
  return {
    type,
    question: '',
    answer: '',
    accepted: [],
    distractors: type === 'qcm' ? ['', '', ''] : [],
    steps: hasSteps(type) ? [''] : [],
    units: [],
    hint: '',
    note: '',
    tense: '',
    person: '',
  };
}

export function hasSteps(type: CardType): boolean {
  return type === 'methode' || type === 'exercice' || type === 'application';
}

/** Le vocabulaire se révise dans les deux sens, les autres fiches dans un seul. */
export function directionsOf(type: CardType): readonly Direction[] {
  return type === 'vocabulaire' ? ['recto', 'verso'] : ['recto'];
}

export function itemId(cardId: string, direction: Direction): string {
  return `${cardId}:${direction}`;
}

/**
 * Prépare les révisions d'un lot de fiches.
 * Tous les rectos passent avant les versos : on apprend d'abord à reconnaître un mot,
 * puis à l'écrire, et pas les deux à la suite.
 */
export function itemsForCards(cards: readonly Card[], firstOrder: number): Item[] {
  const items: Item[] = [];
  let order = firstOrder;
  for (const direction of ['recto', 'verso'] as const) {
    for (const card of cards) {
      if (!directionsOf(card.type).includes(direction)) continue;
      items.push({
        ...newSchedule(),
        id: itemId(card.id, direction),
        cardId: card.id,
        subjectId: card.subjectId,
        chapterId: card.chapterId,
        direction,
        order: order++,
      });
    }
  }
  return items;
}

/** Comment on répond : retourner la fiche, écrire la réponse ou choisir dans un QCM. */
export type AnswerMode = 'retourner' | 'ecrire' | 'choisir';

export function answerMode(type: CardType, direction: Direction): AnswerMode {
  switch (type) {
    case 'qcm':
      return 'choisir';
    case 'conjugaison':
    case 'trou':
    case 'ecrit':
      return 'ecrire';
    case 'vocabulaire':
      return direction === 'verso' ? 'ecrire' : 'retourner';
    default:
      return 'retourner';
  }
}

/** Le texte à prononcer dans la langue étudiée, ou null s'il n'y en a pas. */
export function spokenText(card: CardContent): string | null {
  switch (card.type) {
    case 'vocabulaire':
      return firstVariant(card.question);
    case 'conjugaison':
      return [card.person, firstVariant(card.answer)].filter(Boolean).join(' ');
    case 'trou':
      return fillBlank(card.question, firstVariant(card.answer));
    case 'ecrit':
      return firstVariant(card.answer);
    default:
      return null;
  }
}

/** « el coche / el carro » → « el coche » */
function firstVariant(text: string): string {
  return (text.split('/')[0] ?? text).trim();
}

/**
 * Repère le trou d'une phrase, même s'il est écrit avec des points ou un autre nombre de
 * tirets. Dans une phrase entière, cache le mot manquant, quelle que soit son apostrophe.
 */
export function withBlank(sentence: string, answer: string): string {
  const blank = /_{2,}|…|\.{3,}|\[\s*\]|\(\s*\)/;
  if (blank.test(sentence)) return sentence.replace(blank, () => BLANK);
  const missing = firstVariant(answer);
  if (!missing) return sentence;
  const word = missing
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/['’]/g, "['’]");
  const whole = new RegExp(`(^|[^\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, 'iu');
  return sentence.replace(whole, (_match, before: string) => before + BLANK);
}

export function fillBlank(sentence: string, answer: string): string {
  return sentence.replace(BLANK, () => answer);
}

/** Clé de comparaison pour repérer une fiche déjà présente dans le chapitre. */
export function duplicateKey(card: CardContent): string {
  const parts = [card.type, card.question, card.tense, card.person];
  return parts
    .join('|')
    .normalize('NFC')
    .toLocaleLowerCase('fr-FR')
    .replace(/[’‘]/g, "'")
    .replace(/[\s.!?¿¡:;,]+/g, ' ')
    .trim();
}
