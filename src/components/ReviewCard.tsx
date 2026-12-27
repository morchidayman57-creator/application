/*
 * Une carte pendant une séance. Il y a trois façons de répondre :
 * retourner la fiche, écrire la réponse, ou choisir dans un QCM.
 */
import { useState, type ReactNode, type RefObject } from 'react';
import { acceptedAnswers, checkAnswer, markAccents, type CheckedAnswer } from '../domain/answer';
import { answerMode } from '../domain/cards';
import { shuffledChoices } from '../domain/quiz';
import { subjectInfo, usesLatex } from '../domain/subjects';
import type { Card, DayKey, Grade, Item } from '../domain/types';
import { Button } from './Button';
import { Answer, Question } from './CardFace';
import { Grades } from './Grades';
import { Icon } from './Icon';
import { Rich } from './Rich';

export interface ReviewCardProps {
  item: Item;
  card: Card;
  today: DayKey;
  retry: boolean;
  /** En-tête de la fiche : matière, chapitre, bouton modifier. */
  header: (revealed: boolean) => ReactNode;
  /** Le champ de réponse, pour que la séance puisse y placer le curseur. */
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onGrade: (grade: Grade) => void;
}

export function ReviewCard(props: ReviewCardProps) {
  switch (answerMode(props.card.type, props.item.direction)) {
    case 'choisir':
      return <ChoiceCard {...props} />;
    case 'ecrire':
      return <WrittenCard {...props} />;
    default:
      return <FlipCard {...props} />;
  }
}

/* ------------------------------------------------------------------ */

function FlipCard({ item, card, today, retry, header, onGrade }: ReviewCardProps) {
  const stepCount = card.steps.length;
  const [shown, setShown] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const face = { card, subjectId: card.subjectId, direction: item.direction };

  const next = () => {
    if (shown + 1 >= stepCount) {
      setShown(stepCount);
      setRevealed(true);
    } else {
      setShown(shown + 1);
    }
  };

  return (
    <>
      <article className="index-card session-card">
        {header(revealed)}
        <Question {...face} />
        {(revealed || shown > 0) && (
          <div className="answer" aria-live="polite">
            <hr />
            <Answer {...face} steps={shown} partial={!revealed} />
          </div>
        )}
      </article>
      <div className="session-actions">
        {revealed ? (
          <Grades schedule={item} today={today} retry={retry} onGrade={onGrade} />
        ) : stepCount > 0 ? (
          <>
            {stepCount > 1 && (
              <Button
                look="secondaire"
                onClick={() => {
                  setShown(stepCount);
                  setRevealed(true);
                }}
              >
                Tout voir
              </Button>
            )}
            <Button onClick={next}>
              {stepCount === 1
                ? 'Voir la correction'
                : shown === 0
                  ? 'Voir la première étape'
                  : `Étape suivante (${shown + 1} sur ${stepCount})`}
            </Button>
          </>
        ) : (
          <Button onClick={() => setRevealed(true)}>Voir la réponse</Button>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */

const SPANISH_LETTERS = ['á', 'é', 'í', 'ó', 'ú', 'ü', 'ñ', '¿', '¡'];

const VERDICTS = {
  juste: { look: 'good', icon: 'coche', text: 'C’est juste' },
  accent: { look: 'warn', icon: 'coche', text: 'C’est juste, mais attention aux accents' },
  faux: { look: 'bad', icon: 'fermer', text: 'Ce n’est pas ça' },
  passe: { look: 'bad', icon: 'fermer', text: 'Voici la réponse' },
} as const;

function WrittenCard({ item, card, today, retry, header, inputRef, onGrade }: ReviewCardProps) {
  const { lang, language } = subjectInfo(card.subjectId);
  const [typed, setTyped] = useState('');
  const [result, setResult] = useState<CheckedAnswer | null>(null);
  const face = { card, subjectId: card.subjectId, direction: item.direction };
  const centered = card.type === 'vocabulaire' || card.type === 'conjugaison';
  const toWrite = card.type === 'vocabulaire' ? 'question' : 'answer';

  const check = (text: string) => {
    inputRef.current?.blur();
    const accepted = acceptedAnswers(card, toWrite);
    setResult(checkAnswer(text, accepted, { english: lang === 'en' }));
    window.scrollTo({ top: 0 });
  };

  const insert = (letter: string) => {
    const input = inputRef.current;
    if (!input) return;
    input.setRangeText(letter, input.selectionStart, input.selectionEnd, 'end');
    input.focus();
    setTyped(input.value);
  };

  if (result) {
    const answered = typed.trim() !== '';
    const verdict = VERDICTS[answered ? result.verdict : 'passe'];
    const accents =
      result.verdict === 'accent' ? <Accents typed={typed} expected={result.expected} /> : undefined;
    // Si une autre réponse acceptée a été écrite, elle est montrée à part.
    const isMain = result.expected === card[toWrite];
    return (
      <>
        <article className="index-card session-card">
          {header(true)}
          <Question {...face} />
          <div className={`answer ${centered ? 'is-centered' : ''}`} aria-live="polite">
            <p className={`verdict verdict-${verdict.look}`}>
              <Icon name={verdict.icon} />
              {verdict.text}
            </p>
            {answered && result.verdict !== 'juste' && (
              <p className="your-answer">
                Tu as écrit : <span lang={lang}>{typed.trim()}</span>
              </p>
            )}
            {accents && !isMain && (
              <p className="your-answer">
                Avec les accents : <strong lang={lang}>{accents}</strong>
              </p>
            )}
            <Answer {...face} marked={isMain ? accents : undefined} />
          </div>
        </article>
        <div className="session-actions">
          <Grades
            schedule={item}
            today={today}
            retry={retry}
            suggested={result.verdict === 'faux' ? 'again' : 'good'}
            onGrade={onGrade}
          />
        </div>
      </>
    );
  }

  return (
    <article className="index-card session-card">
      {header(false)}
      <Question {...face} />
      <form
        className="written"
        onSubmit={(event) => {
          event.preventDefault();
          check(typed);
        }}
      >
        <textarea
          ref={inputRef}
          rows={1}
          value={typed}
          lang={lang}
          aria-label={`Ta réponse en ${language}`}
          placeholder={`Écris en ${language}`}
          enterKeyHint="done"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => setTyped(event.target.value.replace(/\n/g, ''))}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
            event.preventDefault();
            if (typed.trim()) check(typed);
          }}
        />
        {lang === 'es' && (
          <div className="letters" role="group" aria-label="Lettres espagnoles">
            {SPANISH_LETTERS.map((letter) => (
              <button
                key={letter}
                type="button"
                lang="es"
                onPointerDown={(event) => event.preventDefault()}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insert(letter)}
              >
                {letter}
              </button>
            ))}
          </div>
        )}
        <Button type="submit" disabled={!typed.trim()}>
          Vérifier
        </Button>
        <Button
          look="discret"
          onClick={() => {
            setTyped('');
            check('');
          }}
        >
          Je ne sais pas
        </Button>
      </form>
    </article>
  );
}

/** La bonne réponse, avec les accents oubliés ou en trop mis en valeur. */
function Accents({ typed, expected }: { typed: string; expected: string }) {
  return markAccents(typed, expected).map(({ text, accent }, index) =>
    accent ? (
      <mark key={index} className="accent">
        {text}
      </mark>
    ) : (
      text
    ),
  );
}

/* ------------------------------------------------------------------ */

function ChoiceCard({ item, card, header, onGrade }: ReviewCardProps) {
  const latex = usesLatex(subjectInfo(card.subjectId).kind);
  const [choices] = useState(() => shuffledChoices(card));
  const [chosen, setChosen] = useState<number | null>(null);
  const right = chosen !== null && choices[chosen]?.correct === true;

  const next = () => {
    if (!right) onGrade('again');
    // Une question réussie dès la première fois revient un peu plus tard que les autres.
    else onGrade(item.due === null && item.lapses === 0 ? 'easy' : 'good');
  };

  return (
    <>
      <article className="index-card session-card">
        {header(chosen !== null)}
        <Question card={card} subjectId={card.subjectId} />
        <ul className="choices">
          {choices.map((choice, index) => {
            const state =
              chosen === null ? '' : choice.correct ? 'is-right' : index === chosen ? 'is-wrong' : 'is-off';
            return (
              <li key={index}>
                <button
                  type="button"
                  className={`choice ${state}`}
                  disabled={chosen !== null}
                  onClick={() => setChosen(index)}
                >
                  <span className="choice-mark">
                    {state === 'is-right' && <Icon name="coche" size={20} />}
                    {state === 'is-wrong' && <Icon name="fermer" size={20} />}
                  </span>
                  <Rich text={choice.text} latex={latex} />
                  {state === 'is-right' && <span className="visually-hidden">, bonne réponse</span>}
                  {state === 'is-wrong' && <span className="visually-hidden">, ta réponse</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {chosen !== null && (
          <div className="answer" role="status">
            <p className={`verdict verdict-${right ? 'good' : 'bad'}`}>
              <Icon name={right ? 'coche' : 'fermer'} />
              {right ? 'C’est juste' : 'Ce n’est pas ça'}
            </p>
            {card.note && (
              <p className="face-note">
                <Rich text={card.note} latex={latex} />
              </p>
            )}
          </div>
        )}
      </article>
      {chosen !== null && (
        <div className="session-actions">
          <Button onClick={next}>Continuer</Button>
        </div>
      )}
    </>
  );
}
