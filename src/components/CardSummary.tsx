import { BLANK } from '../domain/cards';
import { subjectInfo, typeLabel, usesLatex } from '../domain/subjects';
import type { CardContent, CardType, SubjectId } from '../domain/types';
import { Rich } from './Rich';

const FOREIGN_QUESTION: readonly CardType[] = ['vocabulaire', 'conjugaison', 'trou'];

/** Une fiche en quelques lignes, pour les listes. */
export function CardSummary({ card, subjectId }: { card: CardContent; subjectId: SubjectId }) {
  const { kind, lang } = subjectInfo(subjectId);
  const latex = usesLatex(kind);
  const details = [card.tense, card.person].filter(Boolean).join(', ');
  return (
    <span className="row-text card-summary">
      <small>{typeLabel(card.type, kind)}</small>
      <strong>
        <Rich
          text={card.question.replace(BLANK, '…') || 'Sans question'}
          latex={latex}
          lang={FOREIGN_QUESTION.includes(card.type) ? lang : undefined}
        />
        {details && `, ${details}`}
      </strong>
      <span className="card-answer">
        <Rich text={card.answer || card.steps[0] || ''} latex={latex} />
      </span>
    </span>
  );
}
