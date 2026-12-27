/*
 * Écrire une formule sans connaître le code LaTeX.
 * Les fonctions « format… » transforment ce qui est tapé en formule ; les fonctions
 * « plain… » font l'inverse, pour modifier une formule avec le moins de code possible.
 */
import { NUMBER_SETS, renderFormula, strayCommand } from './formulas';

/* Équations chimiques ------------------------------------------------- */

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-',
};

const RAISED = /[⁰¹²³⁴-⁹⁺⁻]+/g;
const lower = (raised: string) => [...raised].map((c) => SUPERSCRIPTS[c] ?? '').join('');

/** Toutes les flèches que l'on peut taper ; le premier groupe est rempli si elle va dans les deux sens. */
const ARROWS = /\s*(?:(⇌|⇄|<[-–—=]+>)|→|⟶|[-–—=]+>)\s*/g;

/** Sans le signe ^, le chiffre d'une charge passerait en indice : Cu2+ est Cu²⁺, SO42- est SO₄²⁻. */
const SIMPLE_ION =
  /(^|[\s+])(\d*(?:Mg|Ca|Ba|Cr|Mn|Fe|Co|Ni|Cu|Zn|Sn|Pb|Hg|Al|O|S))([2-4][+-])(?=$|[\s(])/g;
const GROUPED_ION = /([A-Za-z)][2-9])([2-4][+-])(?=$|[\s(])/g;

/**
 * Accepte une équation chimique écrite simplement, « CH4 + 2 O2 -> CO2 + 2 H2O »,
 * et la met en forme : indices, charges et flèche.
 */
export function formatEquation(source: string): string {
  const text = source.trim();
  if (!text || /\\ce\b/.test(text) || text.includes('$')) return wrapBareLatex(text);
  const plain = text
    .replace(/[₀-₉]/g, (c) => String(SUBSCRIPTS.indexOf(c)))
    .replace(RAISED, (run) => `^${lower(run)}`)
    .replace(ARROWS, (_arrow, both?: string) => (both ? ' <=> ' : ' -> '))
    .replace(SIMPLE_ION, '$1$2^$3')
    .replace(GROUPED_ION, '$1^$2');
  const hasArrow = / (?:->|<=>) /.test(plain);
  const hasEqual = / = /.test(plain) && !/\p{Ll}{3}/u.test(plain);
  if (!hasArrow && !hasEqual) return text;
  const formula = `\\ce{${plain}}`;
  return renderFormula(formula, false).ok ? `$${formula}$` : text;
}

export function plainEquation(source: string): string {
  return /^\$\\ce\{([^$]*)\}\$$/.exec(source.trim())?.[1] ?? source;
}

/* Formules ------------------------------------------------------------ */

const FUNCTIONS = /(^|[^a-zA-Z\\])(cos|sin|tan|ln|log|exp|lim)(?![a-zA-Z])/g;
const LITTLE_WORDS = /(?:^|\P{L})(?:ou|et|si|de|du|en|la|le|un)(?!\p{L})/u;
const SIGNS = /[=^_+*/×÷±<>≤≥≠≈∈∉∪∩→⇒⇔√⁰¹²³⁴-⁹]/;
const TYPED: [RegExp, string][] = [
  [/√\(([^()]*)\)/g, '\\sqrt{$1}'],
  [/√(\p{L}|\d+)/gu, '\\sqrt{$1}'],
  [/<=>/g, '⇔'],
  [/=>/g, '⇒'],
  [/->/g, '→'],
  [/\+\/-/g, '±'],
  [/<=/g, '≤'],
  [/>=/g, '≥'],
  // Seulement entre deux termes : l'étoile de ℝ* n'est pas une multiplication.
  [/([\p{L}\d)}\]]) ?\* ?(?=[\p{L}\d(\\])/gu, '$1 × '],
];

/**
 * Met en forme un champ qui ne contient qu'une formule, tapée simplement : « U = R * I »,
 * « b² - 4ac », « √(a+b) » ou « vitesse = \frac{distance}{temps} ».
 */
export function formatPlainFormula(source: string): string {
  const text = source.trim();
  if (/\$|\\(?:[([]|ce\b|pu\b)/.test(text)) return wrapBareLatex(text);
  const hasCode = /\\[a-zA-Z]/.test(text);
  const rest = text.replace(FUNCTIONS, '$1');
  const hasWords = /\p{Ll}{3,}/u.test(rest) || LITTLE_WORDS.test(rest);
  if (!hasCode && (hasWords || !SIGNS.test(text))) return text;
  const tex = TYPED.reduce(
    (result, [typed, code]) => result.replace(typed, code),
    text.replace(FUNCTIONS, '$1\\$2 ').replace(RAISED, (run) => {
      return run.length > 1 ? `^{${lower(run)}}` : `^${lower(run)}`;
    }),
  );
  if (hasCode) return `$${uprightWords(tex)}$`;
  return renderFormula(tex, false).ok ? `$${tex}$` : text;
}

/** Un symbole seul s'écrit comme dans la formule : « U », « Ec », « Δt ». */
export function formatSymbol(source: string): string {
  const text = source.trim();
  return /^[\p{L}\d]{1,4}$/u.test(text) ? `$${text}$` : formatPlainFormula(text);
}

const CODE_OR_WORDS =
  /\\(?:begin|end|text|mathrm|mathbf|mathbb|mathcal|operatorname)\{[^{}]*\}|\\[a-zA-Z]+|\p{L}\p{Ll}{2,}(?:(?: [dl][’']|[ ’'-])\p{L}{2,})*/gu;

/** Dans une formule, les lettres d'un mot seraient en italique et sans espaces. */
function uprightWords(tex: string): string {
  return tex.replace(CODE_OR_WORDS, (part, offset: number) => {
    if (part.startsWith('\\')) return part;
    const before = /[\p{L}\d)}] $/u.test(tex.slice(0, offset)) ? ' ' : '';
    const after = /^ [\p{L}\d(\\]/u.test(tex.slice(offset + part.length)) ? ' ' : '';
    return `\\text{${before}${part}${after}}`;
  });
}

/** Ajoute les signes $ oubliés quand tout le texte est une formule. */
export function wrapBareLatex(source: string): string {
  if (/\$|\\\(|\\\[/.test(source) || !strayCommand(source)) return source;
  const outside = source.replace(/\\(?:text|mathrm|ce|pu)\{[^{}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '');
  const hasWords = /\p{L}{3,}/u.test(outside);
  return !hasWords && renderFormula(source, false).ok ? `$${source}$` : source;
}

/* Et l'inverse -------------------------------------------------------- */

/** Les codes qui ont un symbole équivalent, plus facile à lire. */
const READABLE: Record<string, string> = {
  times: '×', div: '÷', pm: '±', leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠',
  approx: '≈', infty: '∞', in: '∈', notin: '∉', cup: '∪', cap: '∩', to: '→', rightarrow: '→',
  Rightarrow: '⇒', Leftrightarrow: '⇔', Delta: 'Δ', Omega: 'Ω', Sigma: 'Σ', alpha: 'α',
  beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', rho: 'ρ',
  sigma: 'σ', tau: 'τ', varphi: 'φ', omega: 'ω',
};

function looksSame(a: string, b: string, display: boolean): boolean {
  const [first, second] = [a, b].map((tex) => {
    const result = renderFormula(tex, display);
    return result.ok ? result.html.replace(/<annotation[^]*?<\/annotation>/, '') : null;
  });
  return first !== null && first === second;
}

/** Écrit × pour \times, Δ pour \Delta… à condition que l'affichage reste le même. */
function simplify(tex: string, display: boolean): string {
  const simple = tex
    .replace(/\\([a-zA-Z]+)( (?=[\p{L}\d]))?/gu, (code, name: string, space = '') => {
      const symbol = READABLE[name];
      if (!symbol) return code;
      return /\p{L}/u.test(symbol) ? symbol : symbol + space;
    })
    .replace(/\\mathbb\{([A-Z])\}/g, (code, letter: string) => {
      return Object.keys(NUMBER_SETS).find((set) => NUMBER_SETS[set] === letter) ?? code;
    });
  return looksSame(simple, tex, display) ? simple : tex;
}

/** Un texte dont les formules sont écrites aussi simplement que possible. */
export function plainText(source: string): string {
  return source.replace(
    /(\$\$?)([^$]+)\1/g,
    (_formula, sign: string, tex: string) => sign + simplify(tex, sign === '$$') + sign,
  );
}

/** Une formule seule, sans signes $ ni \text{…}, si `format` sait les remettre. */
export function plainFormula(source: string, format = formatPlainFormula): string {
  const tex = /^\$([^$]+)\$$/.exec(source.trim())?.[1];
  if (tex === undefined) return plainText(source);
  const simple = simplify(tex, false);
  const candidates = [simple.replace(/\\text\{([^{}]*)\}/g, '$1'), simple, tex];
  const plain = candidates.find((candidate) => {
    const formatted = /^\$([^$]+)\$$/.exec(format(candidate))?.[1];
    return formatted !== undefined && looksSame(formatted, tex, false);
  });
  return plain ?? plainText(source);
}
