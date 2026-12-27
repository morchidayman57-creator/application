import { BLANK, hasSteps, withBlank } from './cards';
import {
  formatEquation,
  formatPlainFormula,
  formatSymbol,
  plainEquation,
  plainFormula,
  plainText,
  wrapBareLatex,
} from './formulaInput';
import { formulaProblems } from './formulas';
import type { CardContent, CardType } from './types';

export interface CardCheck {
  /** Empêchent d'enregistrer la fiche. */
  problems: string[];
  /** À relire, sans bloquer. */
  warnings: string[];
}

/** Remet une fiche au propre : espaces et lignes vides en trop, formules, trou. */
export function tidyCard(card: CardContent, latex: boolean): CardContent {
  const clean = (text: string) => (latex ? wrapBareLatex(text.trim()) : text.trim());
  const list = (values: string[]) => values.map(clean).filter(Boolean);
  const question = clean(card.question);
  let answer = clean(card.answer);
  if (card.type === 'equation') answer = formatEquation(card.answer);
  else if (card.type === 'formule' && latex) answer = formatPlainFormula(card.answer);

  return {
    ...card,
    question: card.type === 'trou' ? withBlank(question, answer) : question,
    answer,
    accepted: list(card.accepted),
    distractors: list(card.distractors),
    steps: list(card.steps),
    units: card.units
      .map((unit) => ({
        symbol: latex ? formatSymbol(unit.symbol) : clean(unit.symbol),
        quantity: clean(unit.quantity),
        unit: clean(unit.unit),
      }))
      .filter((unit) => unit.symbol || unit.quantity || unit.unit),
    hint: clean(card.hint),
    note: clean(card.note),
    tense: card.tense.trim(),
    person: card.person.trim(),
  };
}

/** L'inverse, pour le formulaire : les formules y sont écrites avec le moins de code possible. */
export function plainCard(card: CardContent, latex: boolean): CardContent {
  if (!latex) return card;
  let answer = plainText(card.answer);
  if (card.type === 'equation') answer = plainEquation(card.answer);
  else if (card.type === 'formule') answer = plainFormula(card.answer);

  return {
    ...card,
    question: plainText(card.question),
    answer,
    distractors: card.distractors.map(plainText),
    steps: card.steps.map(plainText),
    units: card.units.map((unit) => ({
      symbol: plainFormula(unit.symbol, formatSymbol),
      quantity: plainText(unit.quantity),
      unit: plainText(unit.unit),
    })),
    hint: plainText(card.hint),
    note: plainText(card.note),
  };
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
    problems.push('Je ne trouve pas le mot manquant dans la phrase.');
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
