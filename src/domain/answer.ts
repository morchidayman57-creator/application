/*
 * Vérification des réponses écrites en espagnol et en anglais.
 * Une erreur d'accent est signalée, mais la réponse compte comme juste.
 */
import type { CardContent } from './types';

export type Verdict = 'juste' | 'accent' | 'faux';

export interface CheckedAnswer {
  verdict: Verdict;
  /** La bonne réponse à montrer : la variante la plus proche de ce qui a été écrit. */
  expected: string;
}

/** Tout ce qui ne compte pas comme une faute : majuscules, ponctuation, espaces en trop. */
export function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[’‘ʼ´`]/g, "'")
    .replace(/[.,;:!?¿¡«»"“”…]/g, ' ')
    .replace(/[-–—]/g, ' ')
    .toLocaleLowerCase('fr-FR')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * Développe les écritures courantes :
 * « el coche / el carro » donne deux réponses, « (to) go » accepte « go » et « to go ».
 */
function variantsOf(text: string): string[] {
  return text
    .split('/')
    .flatMap((part) => [
      part.replace(/[()]/g, ''),
      part.replace(/\([^)]*\)/g, ' '),
    ])
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => normalize(part) !== '');
}

export function acceptedAnswers(card: CardContent, side: 'question' | 'answer'): string[] {
  return [...new Set([card[side], ...card.accepted].flatMap(variantsOf))];
}

export function checkAnswer(
  typed: string,
  accepted: readonly string[],
  options: { english?: boolean } = {},
): CheckedAnswer {
  const forms = (text: string) => {
    const clean = normalize(text);
    // En anglais, « go » et « to go » désignent le même infinitif.
    return options.english ? clean.replace(/^to /, '') : clean;
  };
  const mine = forms(typed);
  const first = accepted[0] ?? '';
  if (mine === '') return { verdict: 'faux', expected: first };

  const exact = accepted.find((answer) => forms(answer) === mine);
  if (exact !== undefined) return { verdict: 'juste', expected: exact };

  const almost = accepted.find((answer) => stripAccents(forms(answer)) === stripAccents(mine));
  if (almost !== undefined) return { verdict: 'accent', expected: almost };

  return { verdict: 'faux', expected: first };
}

export interface Letter {
  text: string;
  /** Vrai si cette lettre porte un accent oublié ou en trop dans la réponse écrite. */
  accent: boolean;
}

/** Découpe la bonne réponse pour mettre en valeur les lettres dont l'accent diffère. */
export function markAccents(typed: string, expected: string): Letter[] {
  const mine = [...normalize(typed)];
  let position = 0;
  return [...expected.normalize('NFC')].map((letter) => {
    const plain = normalize(letter);
    if (plain === '' || plain === "'") {
      // Une espace ou un signe : on avance seulement si la réponse écrite en a un aussi.
      if (mine[position] === ' ' || mine[position] === "'") position++;
      return { text: letter, accent: false };
    }
    if (mine[position] === ' ' && plain !== ' ') position++;
    const typedLetter = mine[position++] ?? '';
    return {
      text: letter,
      accent: typedLetter !== plain && stripAccents(typedLetter) === stripAccents(plain),
    };
  });
}
