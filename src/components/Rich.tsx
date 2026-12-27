import { memo, type ReactNode } from 'react';
import { renderFormula, splitMath } from '../domain/formulas';

/** Empêche « ? », « ! », « : » ou « » » de se retrouver seuls au début d'une ligne. */
export function frenchSpaces(text: string): string {
  return text.replace(/ (?=[?!:;»%])/g, '\u00A0').replace(/« /g, '«\u00A0');
}

interface RichProps {
  text: string;
  /** Vrai en maths et physique-chimie : les passages entre $ sont des formules. */
  latex?: boolean;
  /** Langue du texte, pour la lecture par VoiceOver. */
  lang?: string;
}

export const Rich = memo(function Rich({ text, latex = false, lang }: RichProps) {
  return (
    <span className="rich" lang={lang}>
      {latex ? <WithFormulas text={text} /> : frenchSpaces(text)}
    </span>
  );
});

/** Une formule courte reste d'un seul tenant ; une longue peut passer à la ligne après un signe. */
const SHORT_FORMULA = 24;

function WithFormulas({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let glued = '';
  const segments = splitMath(text);
  segments.forEach((segment, index) => {
    if (segment.kind === 'text') {
      parts.push(frenchSpaces(segment.value.slice(glued.length)));
      glued = '';
      return;
    }
    const formula = <Formula key={index} tex={segment.value} display={segment.display} />;
    const next = segments[index + 1];
    // Une virgule ou un point reste collé à la formule qui le précède.
    const punctuation =
      !segment.display && next?.kind === 'text' ? (/^ ?[.,;:!?)»]+/.exec(next.value)?.[0] ?? '') : '';
    if (punctuation && segment.value.length <= SHORT_FORMULA) {
      glued = punctuation;
      parts.push(
        <span key={index} className="nowrap">
          {formula}
          {frenchSpaces(punctuation)}
        </span>,
      );
    } else {
      parts.push(formula);
    }
  });
  return parts;
}

function Formula({ tex, display }: { tex: string; display: boolean }) {
  const rendered = renderFormula(tex, display);
  if (!rendered.ok) {
    return (
      <code className="bad-formula" title="Formule illisible">
        {tex}
      </code>
    );
  }
  return (
    <span
      className={display ? 'formula-block' : tex.length <= SHORT_FORMULA ? 'formula nowrap' : 'formula'}
      // Le HTML vient de KaTeX, qui n'insère jamais le texte de la formule tel quel.
      dangerouslySetInnerHTML={{ __html: rendered.html }}
    />
  );
}
