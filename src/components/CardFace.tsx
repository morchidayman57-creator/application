/*
 * Le recto et le verso d'une fiche. Utilisés en séance, dans l'aperçu et dans l'éditeur.
 */
import type { ReactNode } from 'react';
import { BLANK, spokenText } from '../domain/cards';
import { subjectInfo, usesLatex } from '../domain/subjects';
import type { CardContent, Direction, SubjectId, Unit } from '../domain/types';
import { frenchSpaces, Rich } from './Rich';
import { Speak } from './Speak';

interface FaceProps {
  card: CardContent;
  subjectId: SubjectId;
  direction?: Direction;
}

export function Question({ card, subjectId, direction = 'recto' }: FaceProps) {
  const { kind, lang, language } = subjectInfo(subjectId);
  const latex = usesLatex(kind);

  switch (card.type) {
    case 'vocabulaire':
      return direction === 'recto' ? (
        <div className="face face-center">
          <p className="face-task">Que veut dire</p>
          <p className="face-word" lang={lang}>
            {card.question}
          </p>
          <Speak text={spokenText(card) ?? ''} subjectId={subjectId} />
        </div>
      ) : (
        <div className="face face-center">
          <p className="face-task">Comment dit-on en {language}</p>
          <p className="face-word">{frenchSpaces(card.answer)}</p>
        </div>
      );
    case 'conjugaison':
      return (
        <div className="face face-center">
          <p className="face-task">Conjugue</p>
          <p className="face-word" lang={lang}>
            {card.question}
          </p>
          <p className="face-detail">
            {card.tense}
            {card.tense && card.person && ', '}
            {card.person && <span lang={lang}>{card.person}</span>}
          </p>
        </div>
      );
    case 'trou':
      return (
        <div className="face">
          <p className="face-task">Complète la phrase</p>
          <p className="face-text" lang={lang}>
            <Sentence text={card.question} />
          </p>
          {card.hint && <p className="face-detail">Indice : {frenchSpaces(card.hint)}</p>}
        </div>
      );
    default:
      return (
        <div className="face">
          <p className="face-text">
            <Rich text={card.question} latex={latex} />
          </p>
          {card.hint && (
            <p className="face-detail">
              Indice : <Rich text={card.hint} latex={latex} />
            </p>
          )}
        </div>
      );
  }
}

/** La phrase à trous, avec un espace vide ou la réponse à la place des tirets. */
function Sentence({ text, filled }: { text: string; filled?: ReactNode }) {
  const [before = '', ...after] = text.split(BLANK);
  if (after.length === 0) return text;
  return (
    <>
      {before}
      {filled === undefined ? (
        <span className="gap">
          <span className="visually-hidden">mot manquant</span>
        </span>
      ) : (
        <mark>{filled}</mark>
      )}
      {after.join(BLANK)}
    </>
  );
}

interface AnswerProps extends FaceProps {
  /** Nombre d'étapes à montrer ; toutes par défaut. */
  steps?: number;
  /** Masque le résultat tant que les étapes ne sont pas toutes affichées. */
  partial?: boolean;
  /** La réponse écrite, avec ses accents mis en valeur, à la place du texte simple. */
  marked?: ReactNode;
}

export function Answer({
  card,
  subjectId,
  direction = 'recto',
  steps = card.steps.length,
  partial = false,
  marked,
}: AnswerProps) {
  const { kind, lang } = subjectInfo(subjectId);
  const latex = usesLatex(kind);
  const spoken = spokenText(card);

  if (card.type === 'vocabulaire') {
    return (
      <div className="face face-center">
        <p className="face-word" lang={direction === 'recto' ? undefined : lang}>
          {direction === 'recto' ? frenchSpaces(card.answer) : (marked ?? card.question)}
        </p>
        {direction === 'verso' && (
          <>
            <Accepted values={card.accepted} lang={lang} />
            <Speak text={spoken ?? ''} subjectId={subjectId} />
          </>
        )}
        {card.note && (
          <p className="face-note" lang={lang}>
            {card.note}
          </p>
        )}
      </div>
    );
  }

  if (kind === 'langue' && spoken !== null) {
    return (
      <div className={`face ${card.type === 'conjugaison' ? 'face-center' : ''}`}>
        {card.type === 'trou' ? (
          <p className="face-text" lang={lang}>
            <Sentence text={card.question} filled={marked ?? card.answer} />
          </p>
        ) : (
          <p className={card.type === 'conjugaison' ? 'face-word' : 'face-text'} lang={lang}>
            {marked ?? card.answer}
          </p>
        )}
        <Accepted values={card.accepted} lang={lang} />
        <Speak text={spoken} subjectId={subjectId} />
        {card.note && <p className="face-note">{frenchSpaces(card.note)}</p>}
      </div>
    );
  }

  return (
    <div className="face">
      {card.steps.length > 0 && (
        <ol className="steps">
          {card.steps.slice(0, steps).map((step, index) => (
            <li key={index}>
              <Rich text={step} latex={latex} />
            </li>
          ))}
        </ol>
      )}
      {!partial && (
        <>
          {card.answer && (
            <p className={card.steps.length > 0 ? 'face-result' : 'face-answer'}>
              <Rich text={card.answer} latex={latex} />
            </p>
          )}
          {card.units.length > 0 && <Units units={card.units} />}
          {card.note && (
            <p className="face-note">
              <Rich text={card.note} latex={latex} />
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Accepted({ values, lang }: { values: string[]; lang?: string }) {
  if (values.length === 0) return null;
  return (
    <p className="face-detail">
      Aussi accepté : <span lang={lang}>{values.join(' ou ')}</span>
    </p>
  );
}

function Units({ units }: { units: Unit[] }) {
  return (
    <table className="units">
      <thead className="visually-hidden">
        <tr>
          <th scope="col">Symbole</th>
          <th scope="col">Grandeur</th>
          <th scope="col">Unité</th>
        </tr>
      </thead>
      <tbody>
        {units.map((unit, index) => (
          <tr key={index}>
            <th scope="row">
              <Rich text={unit.symbol} latex />
            </th>
            <td>
              <Rich text={unit.quantity} latex />
            </td>
            <td>
              <Rich text={unit.unit} latex />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
