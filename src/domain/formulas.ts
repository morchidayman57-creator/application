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

/**
 * En français, la virgule sépare les décimales. Sans accolades, KaTeX ajouterait une
 * espace après elle, comme dans une liste : « 3, 14 » au lieu de « 3,14 ».
 */
function frenchDecimals(tex: string): string {
  if (/\\(?:ce|pu)\b/.test(tex)) return tex;
  return tex.replace(/(\d),(?=\d)/g, '$1{,}');
}

export type Rendered = { ok: true; html: string } | { ok: false; error: string };

const cache = new Map<string, Rendered>();

export function renderFormula(tex: string, display: boolean): Rendered {
  const key = `${display ? 'D' : 'I'}${tex}`;
  const known = cache.get(key);
  if (known) return known;

  let result: Rendered;
  try {
    const html = katex.renderToString(frenchDecimals(tex), {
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

const COMMAND_IN_TEXT = /\\([a-zA-Z]{2,})/g;

/** Les problèmes de formules dans un texte, décrits simplement. */
export function formulaProblems(source: string): string[] {
  const problems: string[] = [];
  for (const segment of splitMath(source)) {
    if (segment.kind === 'math') {
      if (!renderFormula(segment.value, segment.display).ok) {
        problems.push(`Formule illisible : ${segment.value}`);
      }
      continue;
    }
    const stray = [...segment.value.matchAll(COMMAND_IN_TEXT)].find((m) => isLatexCommand(m[1]!));
    if (stray) problems.push(`${stray[0]} n’est pas entre deux signes $.`);
    else if (/(^|[^\\\d\s])\$|\$(?=[a-zA-Z\\])/.test(segment.value)) {
      problems.push('Il manque un signe $ au début ou à la fin d’une formule.');
    }
  }
  return problems;
}

const SUBSCRIPTS = '₀₁₂₃₄₅₆₇₈₉';
const SUPERSCRIPTS: Record<string, string> = {
  '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4',
  '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁺': '+', '⁻': '-',
};

/**
 * Accepte une équation chimique écrite simplement, « CH4 + 2 O2 -> CO2 + 2 H2O »,
 * et la met en forme : indices, charges et flèche.
 */
export function formatEquation(source: string): string {
  const text = source.trim();
  if (!text || /\\ce\b/.test(text) || text.includes('$')) return wrapBareLatex(text);
  if (!/->|→|⟶|⇌|<=>|⇄/.test(text)) return text;
  const plain = text
    .replace(/[₀-₉]/g, (c) => String(SUBSCRIPTS.indexOf(c)))
    .replace(/[⁰¹²³⁴-⁹⁺⁻]+/g, (run) => `^${[...run].map((c) => SUPERSCRIPTS[c] ?? '').join('')}`)
    .replace(/\s*(?:⇌|⇄|<=>)\s*/g, ' <=> ')
    .replace(/\s*(?:→|⟶|->)\s*/g, ' -> ');
  const formula = `\\ce{${plain}}`;
  return renderFormula(formula, false).ok ? `$${formula}$` : text;
}

/** Ajoute les signes $ oubliés quand tout le texte est une formule. */
export function wrapBareLatex(source: string): string {
  if (/\$|\\\(|\\\[/.test(source)) return source;
  const hasCommand = [...source.matchAll(COMMAND_IN_TEXT)].some((m) => isLatexCommand(m[1]!));
  if (!hasCommand) return source;
  const outside = source.replace(/\\(?:text|mathrm|ce|pu)\{[^{}]*\}/g, '').replace(/\\[a-zA-Z]+/g, '');
  const hasWords = /\p{L}{3,}/u.test(outside);
  return !hasWords && renderFormula(source, false).ok ? `$${source}$` : source;
}
