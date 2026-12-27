/*
 * Un lecteur de JSON indulgent, pour la réponse copiée depuis Claude.
 *
 * Pourquoi ne pas utiliser simplement JSON.parse ? À cause des formules. Dans du JSON,
 * « \f », « \t », « \n », « \r » et « \b » sont des caractères invisibles. Si une barre
 * oblique n'est pas doublée, « \frac » ou « \times » passent sans erreur, mais la formule
 * est abîmée. Ce lecteur reconnaît les commandes LaTeX et leur rend leur barre.
 *
 * Il accepte aussi une réponse coupée avant la fin : les fiches complètes sont gardées.
 */
import { isLatexCommand } from '../domain/formulas';

export interface ParsedJson {
  value: unknown;
  /** Vrai si la fin manque ou est illisible. */
  incomplete: boolean;
  /** Nombre de barres obliques corrigées. */
  repairs: number;
}

export class JsonError extends Error {}

const SPACES = /[\s\uFEFF\u200B\u200C\u200D\u2060]/;

export function parseLenientJson(source: string, options: { latex: boolean }): ParsedJson {
  const reader = new Reader(source, options.latex);
  const value = reader.value();
  return { value, incomplete: reader.incomplete, repairs: reader.repairs };
}

class Reader {
  incomplete = false;
  repairs = 0;
  private position = 0;
  private readonly wellEscaped: boolean;

  constructor(
    private readonly source: string,
    private readonly latex: boolean,
  ) {
    const { doubled, single } = countEscapes(source);
    this.wellEscaped = doubled > 0 && single === 0;
  }

  value(): unknown {
    this.skipSpaces();
    const char = this.source[this.position];
    if (char === undefined) {
      this.incomplete = true;
      return undefined;
    }
    if (char === '{') return this.object();
    if (char === '[') return this.array();
    if (char === '"') return this.string();
    return this.literal();
  }

  private object(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    this.position++;
    for (;;) {
      this.skipSpaces(true);
      const char = this.source[this.position];
      if (char === undefined) {
        this.incomplete = true;
        return result;
      }
      if (char === '}') {
        this.position++;
        return result;
      }
      if (char !== '"') throw new JsonError(this.around());
      const key = this.string();
      if (this.incomplete) return result;
      this.skipSpaces();
      if (this.source[this.position] === undefined) {
        this.incomplete = true;
        return result;
      }
      if (this.source[this.position] !== ':') throw new JsonError(this.around());
      this.position++;
      const value = this.value();
      // Réponse coupée : une liste garde ses éléments complets, le reste est abandonné.
      if ((!this.incomplete || Array.isArray(value)) && key !== '__proto__') result[key] = value;
      if (this.incomplete) return result;
    }
  }

  private array(): unknown[] {
    const result: unknown[] = [];
    this.position++;
    for (;;) {
      this.skipSpaces(true);
      const char = this.source[this.position];
      if (char === undefined) {
        this.incomplete = true;
        return result;
      }
      if (char === ']') {
        this.position++;
        return result;
      }
      try {
        const value = this.value();
        if (this.incomplete) return result;
        result.push(value);
      } catch (error) {
        // La suite est illisible : on garde au moins ce qui précède.
        if (!(error instanceof JsonError) || result.length === 0) throw error;
        this.incomplete = true;
        return result;
      }
    }
  }

  private string(): string {
    const start = ++this.position;
    for (;;) {
      const char = this.source[this.position];
      if (char === undefined) {
        this.incomplete = true;
        return '';
      }
      if (char === '\\') this.position += 2;
      else if (char === '"' && this.isClosingQuote()) break;
      else this.position++;
    }
    const raw = this.source.slice(start, this.position);
    this.position++;
    const decoded = decodeString(raw, { latex: this.latex, wellEscaped: this.wellEscaped });
    this.repairs += decoded.repairs;
    return decoded.text;
  }

  /** Un guillemet oublié au milieu d'une phrase n'est pas suivi de ce qui suit une valeur. */
  private isClosingQuote(): boolean {
    const after = /^[\s\uFEFF\u200B]*(?:$|[}\]:]|,[\s\uFEFF\u200B]*(?:$|["{[}\]]|-?\d|(?:true|false|null)\b))/;
    return after.test(this.source.slice(this.position + 1, this.position + 200));
  }

  private literal(): unknown {
    const match = /^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(
      this.source.slice(this.position, this.position + 40),
    );
    if (!match) throw new JsonError(this.around());
    this.position += match[0].length;
    if (match[0] === 'true') return true;
    if (match[0] === 'false') return false;
    if (match[0] === 'null') return null;
    return Number(match[0]);
  }

  private skipSpaces(commas = false): void {
    for (;;) {
      const char = this.source[this.position];
      if (char === undefined || !(SPACES.test(char) || (commas && char === ','))) return;
      this.position++;
    }
  }

  private around(): string {
    return this.source.slice(Math.max(0, this.position - 15), this.position + 25).trim();
  }
}

interface EscapeCount {
  /** « \\frac » : barre correctement doublée. */
  doubled: number;
  /** « \sqrt » : une barre seule que le JSON n'autorise pas, donc du LaTeX mal échappé. */
  single: number;
}

function countEscapes(source: string): EscapeCount {
  let doubled = 0;
  let single = 0;
  for (let i = 0; i < source.length; i++) {
    if (source[i] !== '\\') continue;
    const next = source[i + 1];
    if (next === '\\') {
      if (/^[a-zA-Z]{2}/.test(source.slice(i + 2, i + 4))) doubled++;
    } else if (next !== undefined && !'"/nrt'.includes(next)) {
      const isUnicode = next === 'u' && /^[0-9a-fA-F]{4}/.test(source.slice(i + 2, i + 6));
      if (!isUnicode) single++;
    }
    i++;
  }
  return { doubled, single };
}

export interface DecodeOptions {
  /** Faux pour les langues : aucune formule, on lit le JSON normalement. */
  latex: boolean;
  /** Vrai si toute la réponse double bien ses barres obliques. */
  wellEscaped: boolean;
}

export function decodeString(
  raw: string,
  { latex, wellEscaped }: DecodeOptions,
): { text: string; repairs: number } {
  const count = countEscapes(raw);
  // Rien n'est doublé dans ce texte : « \\ » y est un vrai retour à la ligne LaTeX.
  const notEscaped = latex && count.single > 0 && count.doubled === 0;
  let text = '';
  let repairs = 0;
  let inMath = false;
  let justOpenedDisplay = false;
  let i = 0;

  while (i < raw.length) {
    const char = raw[i]!;
    const opened = justOpenedDisplay;
    justOpenedDisplay = false;

    if (char === '$') {
      const isDouble = raw[i + 1] === '$';
      inMath = !inMath;
      justOpenedDisplay = inMath && isDouble;
      text += isDouble ? '$$' : '$';
      i += isDouble ? 2 : 1;
      continue;
    }
    if (char !== '\\') {
      text += char;
      i++;
      continue;
    }

    const next = raw[i + 1];
    if (next === undefined) break;

    if (next === '\\') {
      const after = raw[i + 2];
      if (notEscaped) {
        text += '\\\\';
        repairs++;
        i += 2;
        continue;
      }
      text += '\\';
      i += 2;
      if (after === '$') {
        text += '$';
        i++;
      } else if (after === '(' || after === '[') inMath = true;
      else if (after === ')' || after === ']') inMath = false;
      continue;
    }

    if (next === '"' || next === '/') {
      text += next;
      i += 2;
      continue;
    }

    if (next === 'u') {
      const code = /^[0-9a-fA-F]{4}/.exec(raw.slice(i + 2, i + 6));
      if (code) {
        text += String.fromCharCode(parseInt(code[0], 16));
        i += 6;
        continue;
      }
    }

    if ('bfnrt'.includes(next)) {
      const name = /^[a-zA-Z]+/.exec(raw.slice(i + 1))![0];
      const context = { inMath, wellEscaped, atDisplayStart: opened };
      if (latex && isMeantAsLatex(next, name, context)) {
        text += `\\${next}`;
        repairs++;
      } else {
        text += { n: '\n', t: ' ', r: '', b: '', f: '' }[next] ?? '';
      }
      i += 2;
      continue;
    }

    // Toute autre barre seule est interdite en JSON : c'est du LaTeX non échappé.
    if (latex) {
      text += `\\${next}`;
      repairs++;
      if (next === '(' || next === '[') inMath = true;
      if (next === ')' || next === ']') inMath = false;
    } else {
      text += next;
    }
    i += 2;
  }

  return { text: latex ? tidyLatex(text) : text, repairs };
}

/** « \n », « \t »… : vrai caractère spécial, ou début d'une commande comme \neq ou \times ? */
function isMeantAsLatex(
  next: string,
  name: string,
  context: { inMath: boolean; wellEscaped: boolean; atDisplayStart: boolean },
): boolean {
  if (name.length < 2) return false;
  if (next === 'b' || next === 'f') return true;
  if (!isLatexCommand(name)) return false;
  // \ne, \ni et \nu ressemblent à « retour à la ligne, puis e, i ou u ».
  if (next === 'n' && name.length === 2) {
    return context.inMath && !context.wellEscaped && !context.atDisplayStart;
  }
  return true;
}

const MULTILINE = /\\begin\{((?:cases|aligned|align|gathered|split|array|[pbvBV]?matrix)\*?)\}([\s\S]*?)\\end\{\1\}/g;

/** Corrige deux oublis fréquents : une barre doublée deux fois, et un « \\ » réduit à « \ ». */
function tidyLatex(text: string): string {
  return text
    .replace(/(^|[^\\])\\\\([a-zA-Z]{2,})/g, (match, before: string, name: string) =>
      isLatexCommand(name) ? `${before}\\${name}` : match,
    )
    .replace(MULTILINE, (match, name: string, body: string) =>
      body.includes('\\\\')
        ? match
        : `\\begin{${name}}${body.replace(/\\(?=\s)/g, '\\\\')}\\end{${name}}`,
    );
}
