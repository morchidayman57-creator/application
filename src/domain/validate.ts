import { BLANK, hasSteps } from './cards';
import { formulaProblems } from './formulas';
import type { CardContent, CardType } from './types';

export interface CardCheck {
  /** Empêchent d'enregistrer la fiche. */
  problems: string[];
  /** À relire, sans bloquer. */
  warnings: string[];
}

/** Vérifie une fiche, qu'elle vienne de Claude ou soit écrite à la main. */
export function checkCard(card: CardContent, latex: boolean): CardCheck {
  const problems: string[] = [];
  const steps = card.steps.filter((step) => step.trim());

  if (!card.question.trim()) problems.push(MISSING_QUESTION[card.type] ?? 'Il manque la question.');
  if (!card.answer.trim() && !(hasSteps(card.type) && steps.length > 0)) {
    problems.push(card.type === 'vocabulaire' ? 'Il manque la traduction.' : 'Il manque la réponse.');
  }
  if (card.type === 'trou' && card.question.trim() && !card.question.includes(BLANK)) {
    problems.push(`Écris ${BLANK} à l’endroit du mot manquant.`);
  }
  if (card.type === 'qcm') {
    const wrong = card.distractors.map((d) => d.trim()).filter(Boolean);
    if (wrong.length === 0) problems.push('Il faut au moins une mauvaise réponse.');
    if (wrong.includes(card.answer.trim())) {
      problems.push('Une mauvaise réponse est identique à la bonne.');
    }
  }

  const texts = latex
    ? [
        card.question,
        card.answer,
        card.hint,
        card.note,
        ...steps,
        ...card.distractors,
        ...card.units.flatMap((unit) => [unit.symbol, unit.quantity, unit.unit]),
      ]
    : [];
  return { problems, warnings: [...new Set(texts.flatMap(formulaProblems))] };
}

const MISSING_QUESTION: Partial<Record<CardType, string>> = {
  vocabulaire: 'Il manque le mot à apprendre.',
  conjugaison: 'Il manque le verbe.',
  trou: 'Il manque la phrase.',
};
