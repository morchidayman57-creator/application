import { useEffect } from 'react';
import { Button } from '../components/Button';
import { frenchSpaces, Rich } from '../components/Rich';
import { useStore } from '../data/store';
import { fillBlank } from '../domain/cards';
import { streakOf } from '../domain/stats';
import { subjectInfo, usesLatex } from '../domain/subjects';
import type { Card, Grade, Item } from '../domain/types';
import { plural } from '../domain/words';
import { goBack } from '../router';
import type { SessionKind } from './Session';

interface SessionEndProps {
  kind: SessionKind;
  first: ReadonlyMap<string, Grade>;
  onRetry: (ids: string[]) => void;
}

/** L'appréciation en rouge, comme sur une copie. */
function remark(ratio: number): string {
  if (ratio === 1) return 'Parfait !';
  if (ratio >= 0.8) return 'Très bien !';
  if (ratio >= 0.5) return 'Bien !';
  return 'Courage !';
}

export function SessionEnd({ kind, first, onRetry }: SessionEndProps) {
  const { itemById, cardById, days, today } = useStore();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const total = first.size;
  const missed = [...first].filter(([, grade]) => grade === 'again').map(([id]) => id);
  const correct = total - missed.length;
  const streak = streakOf(days, today);
  const isQuiz = kind === 'qcm';

  if (total === 0) {
    return (
      <div className="session session-over">
        <main>
          <h1>Rien à réviser pour l’instant</h1>
          <p className="lead">Reviens demain, ou entraîne-toi librement depuis l’onglet Réviser.</p>
        </main>
        <div className="session-actions">
          <Button onClick={() => goBack('/')}>Revenir</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="session session-over">
      <main>
        <article className="index-card result">
          <p className="remark">{remark(correct / total)}</p>
          <h1>
            {isQuiz ? (
              <>
                {correct} sur {total}
              </>
            ) : kind === 'jour' ? (
              'C’est fini pour aujourd’hui'
            ) : (
              'Entraînement terminé'
            )}
          </h1>
          <p>
            {isQuiz
              ? missed.length === 0
                ? 'Aucune erreur du premier coup.'
                : 'Seule ta première réponse à chaque question compte.'
              : `${plural(correct, 'carte')} sur ${total} ${correct > 1 ? 'réussies' : 'réussie'} du premier coup.`}
          </p>
          {streak.count > 0 && (
            <p>
              {streak.count === 1
                ? 'Ta série commence : 1 jour.'
                : `Ta série continue : ${streak.count} jours d’affilée.`}
            </p>
          )}
        </article>

        {missed.length > 0 && (
          <section className="section">
            <h2>{isQuiz ? 'Tes erreurs' : 'À retravailler'}</h2>
            <p className="section-text">
              {missed.length > 1 ? 'Ces cartes reviendront demain.' : 'Cette carte reviendra demain.'}
            </p>
            <ul className="missed">
              {missed.map((id) => {
                const item = itemById.get(id);
                const card = item && cardById.get(item.cardId);
                return card ? <Missed key={id} card={card} item={item} /> : null;
              })}
            </ul>
          </section>
        )}
      </main>
      <div className="session-actions">
        {missed.length > 0 && (
          <Button look="secondaire" onClick={() => onRetry(missed)}>
            Refaire les erreurs
          </Button>
        )}
        <Button onClick={() => goBack('/')}>Terminer</Button>
      </div>
    </div>
  );
}

function Missed({ card, item }: { card: Card; item: Item }) {
  const { kind, lang } = subjectInfo(card.subjectId);
  const latex = usesLatex(kind);

  let question = <Rich text={card.question} latex={latex} />;
  let answer = <Rich text={card.answer || card.steps.join('\n')} latex={latex} />;
  if (card.type === 'vocabulaire') {
    const foreign = <span lang={lang}>{card.question}</span>;
    const french = <span>{frenchSpaces(card.answer)}</span>;
    question = item.direction === 'recto' ? foreign : french;
    answer = item.direction === 'recto' ? french : foreign;
  } else if (card.type === 'conjugaison') {
    question = (
      <>
        <span lang={lang}>{card.question}</span>, {card.tense}
        {card.person && (
          <>
            , <span lang={lang}>{card.person}</span>
          </>
        )}
      </>
    );
    answer = <span lang={lang}>{card.answer}</span>;
  } else if (card.type === 'trou') {
    question = <span lang={lang}>{card.question.replace('___', '…')}</span>;
    answer = <span lang={lang}>{fillBlank(card.question, card.answer)}</span>;
  }

  return (
    <li data-subject={card.subjectId}>
      <p className="missed-question">{question}</p>
      <p className="missed-answer">{answer}</p>
      {card.type === 'qcm' && card.note && (
        <p className="missed-note">
          <Rich text={card.note} latex={latex} />
        </p>
      )}
    </li>
  );
}
