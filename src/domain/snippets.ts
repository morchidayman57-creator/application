/*
 * Les raccourcis de la barre de symboles : ils écrivent un symbole, ou le code d'une
 * formule, à la place de l'utilisatrice.
 */
import type { SubjectKind } from './types';

export interface Snippet {
  label: string;
  name: string;
  before: string;
  /** Texte sélectionné après l'insertion, à remplacer. */
  sample?: string;
  after?: string;
  /** Puissance ou indice : s'accroche au mot déjà écrit juste avant. */
  attach?: boolean;
}

/** Un symbole ordinaire : il s'écrit tel quel, dans une phrase comme dans une formule. */
const symbol = (label: string, name: string): Snippet => ({ label, name, before: label });
/** Un signe placé entre deux termes, avec ses espaces. */
const sign = (label: string, name: string): Snippet => ({ label, name, before: ` ${label} ` });

const COMMON: Snippet[] = [
  { label: 'a⁄b', name: 'Fraction', before: '\\frac{', sample: 'a', after: '}{b}' },
  { label: 'x²', name: 'Puissance', before: '^{', sample: '2', after: '}', attach: true },
  { label: 'x₁', name: 'Indice', before: '_{', sample: '1', after: '}', attach: true },
  { label: '√', name: 'Racine carrée', before: '\\sqrt{', sample: 'x', after: '}' },
  sign('×', 'Multiplié par'),
  sign('≠', 'Différent de'),
  sign('≤', 'Inférieur ou égal à'),
  sign('≥', 'Supérieur ou égal à'),
  symbol('Δ', 'Delta'),
  symbol('π', 'Pi'),
];

export const SNIPPETS: Record<SubjectKind, readonly Snippet[]> = {
  maths: [
    ...COMMON,
    sign('±', 'Plus ou moins'),
    symbol('∞', 'Infini'),
    sign('∈', 'Appartient à'),
    symbol('ℝ', 'Ensemble des réels'),
    { label: 'AB⃗', name: 'Vecteur', before: '\\overrightarrow{', sample: 'AB', after: '}' },
    {
      label: '{ système',
      name: 'Système de deux équations',
      before: '\\begin{cases} ',
      sample: 'x + y = 1',
      after: ' \\\\ x - y = 3 \\end{cases}',
    },
  ],
  sciences: [
    { label: 'H₂O', name: 'Formule ou équation chimique', before: '\\ce{', sample: 'H2O', after: '}' },
    ...COMMON,
    { label: '×10ⁿ', name: 'Puissance de dix', before: ' × 10^{', sample: '3', after: '}' },
    symbol('Ω', 'Ohm'),
    symbol('λ', 'Lambda'),
    symbol('ρ', 'Rhô'),
    symbol('θ', 'Thêta'),
  ],
  langue: [],
};

export interface TextEdit {
  text: string;
  selectionStart: number;
  selectionEnd: number;
}

/** Vrai si la position se trouve à l'intérieur d'une formule $…$. */
function isInsideFormula(text: string, position: number): boolean {
  const before = text.slice(0, position).replace(/\\\$/g, '');
  return (before.match(/\$/g)?.length ?? 0) % 2 === 1;
}

/**
 * Insère un raccourci à la place de la sélection. Dans une phrase, une formule est entourée
 * de signes $ ; c'est inutile dans un champ qui ne contient qu'une formule (`alone`).
 */
export function insertSnippet(
  text: string,
  start: number,
  end: number,
  snippet: Snippet,
  alone = false,
): TextEdit {
  let head = text.slice(0, start);
  let tail = text.slice(end);
  let before = /\S$/.test(head) ? snippet.before : snippet.before.trimStart();

  if (!snippet.after) {
    if (before.endsWith(' ')) tail = tail.replace(/^ /, '');
    const position = head.length + before.length;
    return { text: head + before + tail, selectionStart: position, selectionEnd: position };
  }

  const bare = isInsideFormula(text, start) || (alone && !text.includes('$'));
  if (!bare) {
    const base = snippet.attach ? (/[\p{L}\d)]+$/u.exec(head)?.[0] ?? '') : '';
    head = head.slice(0, head.length - base.length);
    before = `$${base}${snippet.before.trimStart()}`;
  }
  const selected = text.slice(start, end) || snippet.sample || '';
  const from = head.length + before.length;
  return {
    text: head + before + selected + snippet.after + (bare ? '' : '$') + tail,
    selectionStart: from,
    selectionEnd: from + selected.length,
  };
}
