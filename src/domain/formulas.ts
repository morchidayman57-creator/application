/*
 * Affichage des formules avec KaTeX, inclus dans l'appli pour fonctionner hors ligne.
 * L'extension mhchem ajoute \ce{…} pour les équations chimiques.
 */
import katex from 'katex';
import 'katex/contrib/mhchem';

export type Segment =
  | { kind: 'text'; value: string }
  | { kind: 'math'; value: string; display: boolean };

const DELIMITERS = [
  { open: '$$', close: '$$', display: true },
  { open: '\\[', close: '\\]', display: true },
  { open: '\\(', close: '\\)', display: false },
  { open: '$', close: '$', display: false },
] as const;

/** Sépare le texte ordinaire des formules écrites entre $…$, $$…$$, \(…\) ou \[…\]. */
export function splitMath(source: string): Segment[] {
  const segments: Segment[] = [];
  let text = '';
  let i = 0;
  const flush = () => {
    if (text) segments.push({ kind: 'text', value: text });
    text = '';
  };

  while (i < source.length) {
    if (source.startsWith('\\$', i)) {
      text += '$';
      i += 2;
      continue;
    }
    const delimiter = DELIMITERS.find((d) => source.startsWith(d.open, i));
    if (delimiter) {
      const start = i + delimiter.open.length;
      const end = findClosing(source, start, delimiter.close);
      const value = end === -1 ? '' : source.slice(start, end).trim();
      if (value) {
        flush();
        segments.push({ kind: 'math', value, display: delimiter.display });
        i = end + delimiter.close.length;
        continue;
      }
    }
    text += source[i];
    i++;
  }
  flush();
  return segments;
}

function findClosing(source: string, from: number, close: string): number {
  for (let i = from; i < source.length; i++) {
    if (source.startsWith(close, i)) return i;
    if (source[i] === '\\') i++; // « \$ » ou « \\ » : on saute le caractère protégé
  }
  return -1;
}

export const NUMBER_SETS: Record<string, string> = { ℕ: 'N', ℤ: 'Z', ℚ: 'Q', ℝ: 'R', ℂ: 'C' };

/** Dans une formule, le clavier de l'iPhone écrit f’(x) pour f'(x), et parfois – pour -. */
const TYPED_SIGNS: Record<string, string> = {
  '’': "'", '′': "'", '”': "''", '″': "''", '–': '-', '—': '-', '\u2011': '-',
};

/** Adapte la formule à KaTeX, sans rien demander à l'utilisatrice. */
function prepare(tex: string): string {
  if (/\\(?:ce|pu)\b/.test(tex)) return tex;
  return (
    tex
      // En français, la virgule sépare les décimales. Sans accolades, KaTeX ajouterait une
      // espace après elle, comme dans une liste : « 3, 14 » au lieu de « 3,14 ».
      .replace(/(\d),(?=\d)/g, '$1{,}')
      // En LaTeX, un signe % seul disparaîtrait avec tout ce qui le suit.
      .replace(/\\.|%/g, (part) => (part === '%' ? '\\%' : part))
      .replace(/[ℕℤℚℝℂ]/g, (set) => `\\mathbb{${NUMBER_SETS[set]}}`)
      .replace(/µ/g, 'μ')
      .replace(/\\text\{[^{}]*\}|[’′”″–—\u2011]/g, (part) => TYPED_SIGNS[part] ?? part)
      // « x^2' » : KaTeX refuse un signe « prime » posé directement sur une puissance.
      .replace(/(\^(?:\w|\{[^{}]*\}))(?=')/g, '$1{}')
  );
}

export type Rendered = { ok: true; html: string } | { ok: false; error: string };

const cache = new Map<string, Rendered>();

export function renderFormula(tex: string, display: boolean): Rendered {
  const key = `${display ? 'D' : 'I'}${tex}`;
  const known = cache.get(key);
  if (known) return known;

  let result: Rendered;
  try {
    const html = katex.renderToString(prepare(tex), {
      displayMode: display,
      throwOnError: true,
      strict: 'ignore',
      trust: false,
      maxSize: 20,
    });
    result = { ok: true, html };
  } catch (error) {
    result = { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  if (cache.size > 500) cache.clear();
  cache.set(key, result);
  return result;
}

const commands = new Map<string, boolean>();

/** KaTeX connaît-il la commande \name ? */
export function isLatexCommand(name: string): boolean {
  let known = commands.get(name);
  if (known === undefined) {
    const result = renderFormula(`\\${name}`, false);
    known = result.ok || !result.error.includes('Undefined control sequence');
    commands.set(name, known);
  }
  return known;
}

/** La première commande LaTeX, comme \frac, trouvée dans un texte sans signes $. */
export function strayCommand(text: string): string | undefined {
  return [...text.matchAll(/\\([a-zA-Z]{2,})/g)].find((m) => isLatexCommand(m[1]!))?.[0];
}

/** Les problèmes de formules dans un texte, décrits simplement. */
export function formulaProblems(source: string): string[] {
  const problems: string[] = [];
  for (const segment of splitMath(source)) {
    if (segment.kind === 'math') {
      if (!renderFormula(segment.value, segment.display).ok) {
        problems.push(`Formule illisible : ${segment.value}`);
      }
      continue;
    }
    const stray = strayCommand(segment.value);
    if (stray) problems.push(`${stray} n’est pas entre deux signes $.`);
    else if (/(^|[^\\\d\s])\$|\$(?=[a-zA-Z\\])/.test(segment.value)) {
      problems.push('Il manque un signe $ au début ou à la fin d’une formule.');
    }
  }
  return problems;
}
