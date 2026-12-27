/*
 * Une séance plein écran : programme du jour, entraînement libre ou QCM.
 */
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { IconButton } from '../components/Button';
import { ReviewCard } from '../components/ReviewCard';
import { SubjectBadge } from '../components/SubjectBadge';
import { toastProblem } from '../components/Toast';
import { db } from '../data/db';
import { addQuiz, recordReview, undoReview } from '../data/repo';
import { useStore, type Store } from '../data/store';
import { toDayKey } from '../domain/dates';
import { keepSiblingsApart } from '../domain/plan';
import { pickQuestions } from '../domain/quiz';
import { answerCurrent, dropCard, startSession, type Session } from '../domain/session';
import { subjectInfo, typeLabel } from '../domain/subjects';
import type { Grade } from '../domain/types';
import { useSubjectBackground } from '../platform/theme';
import { goBack, navigate, type Place } from '../router';
import { SessionEnd } from './SessionEnd';

export type SessionKind = 'jour' | 'entrainement' | 'qcm';

interface Run {
  session: Session;
  /** Première réponse donnée à chaque carte : c'est elle qui compte pour le score. */
  first: ReadonlyMap<string, Grade>;
  past: { session: Session; first: Run['first']; saved: Promise<number | null> | null }[];
}

const begin = (ids: readonly string[]): Run => ({
  session: startSession(ids),
  first: new Map(),
  past: [],
});

/** Une séance mise de côté pendant que l'on corrige une fiche. */
let paused: { key: string; run: Run } | null = null;

export function forgetPausedSession(): void {
  paused = null;
}

/** Choisit les cartes de la séance, une seule fois, au moment où elle s'ouvre. */
function chooseItems(kind: SessionKind, { query }: Place, store: Store): string[] {
  if (kind === 'jour') return store.program.remaining.map((item) => item.id);
  const chapters = new Set((query.get('c') ?? '').split(',').filter(Boolean));
  const count = Number(query.get('n')) || Infinity;
  const candidates = store.items.filter(
    (item) =>
      chapters.has(item.chapterId) &&
      (kind !== 'qcm' || store.cardById.get(item.cardId)?.type === 'qcm'),
  );
  return keepSiblingsApart(pickQuestions(candidates, count, store.today)).map((item) => item.id);
}

export function SessionScreen({ kind, place }: { kind: SessionKind; place: Place }) {
  const store = useStore();
  const key = `${place.depth}${place.path}`;
  const [run, setRun] = useState<Run>(() =>
    paused?.key === key ? paused.run : begin(chooseItems(kind, place, store)),
  );
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { session } = run;
  const entry = session.queue[0];
  const item = entry && store.itemById.get(entry.itemId);
  const card = item && store.cardById.get(item.cardId);

  useSubjectBackground(card?.subjectId ?? null);
  useEffect(forgetPausedSession, []);

  // Une fiche supprimée pendant la séance est simplement passée.
  useEffect(() => {
    if (entry && !card) setRun((r) => ({ ...r, session: dropCard(r.session, entry.itemId) }));
  }, [entry, card]);

  const isOver = session.queue.length === 0 && run.first.size > 0;
  const quizSaved = useRef(false);
  useEffect(() => {
    if (kind !== 'qcm' || !isOver || quizSaved.current) return;
    quizSaved.current = true;
    const played = [...run.first.keys()].flatMap((id) => store.itemById.get(id) ?? []);
    const subjects = new Set(played.map((i) => i.subjectId));
    void addQuiz(db, {
      at: Date.now(),
      date: toDayKey(new Date()),
      subjectId: subjects.size === 1 ? played[0]!.subjectId : null,
      chapterIds: [...new Set(played.map((i) => i.chapterId))],
      total: run.first.size,
      correct: [...run.first.values()].filter((grade) => grade !== 'again').length,
    });
  }, [kind, isOver, run.first, store.itemById]);

  const answer = (grade: Grade) => {
    if (!entry) return;
    // Quand la carte revient après une erreur, sa date de révision est déjà fixée.
    const saved = entry.retry
      ? null
      : recordReview(db, entry.itemId, grade, toDayKey(new Date()));
    saved?.catch(() => toastProblem('Cette réponse n’a pas pu être enregistrée.'));
    const first = entry.retry ? run.first : new Map(run.first).set(entry.itemId, grade);
    // Affichage immédiat : iOS n'ouvre le clavier que pendant le geste de l'utilisatrice.
    flushSync(() =>
      setRun({
        session: answerCurrent(session, grade !== 'again'),
        first,
        past: [...run.past, { session, first: run.first, saved }],
      }),
    );
    window.scrollTo(0, 0);
    inputRef.current?.focus({ preventScroll: true });
  };

  const undo = async () => {
    const last = run.past.at(-1);
    if (!last) return;
    setRun({ session: last.session, first: last.first, past: run.past.slice(0, -1) });
    window.scrollTo(0, 0);
    const journalId = await last.saved?.catch(() => null);
    if (journalId != null) await undoReview(db, journalId);
  };

  if (session.queue.length === 0) {
    return (
      <SessionEnd
        kind={kind}
        first={run.first}
        onRetry={(ids) => {
          quizSaved.current = false;
          setRun(begin(ids));
        }}
      />
    );
  }
  if (!entry || !item || !card) return null;

  const chapter = store.chapterById.get(card.chapterId);
  const { kind: subjectKind } = subjectInfo(card.subjectId);

  return (
    <div className="session">
      <header className="session-bar">
        <IconButton icon="fermer" label="Quitter la séance" onClick={() => goBack('/reviser')} />
        <div
          className="session-progress"
          role="progressbar"
          aria-label="Avancement"
          aria-valuemin={0}
          aria-valuemax={session.total}
          aria-valuenow={session.done}
        >
          <span style={{ width: `${(session.done / session.total) * 100}%` }} />
        </div>
        <span className="session-count">
          {session.done + 1}/{session.total}
        </span>
        {kind !== 'qcm' && (
          <IconButton
            icon="annuler"
            label="Annuler la dernière réponse"
            disabled={run.past.length === 0}
            onClick={() => void undo()}
          />
        )}
      </header>
      <main>
        <ReviewCard
          key={`${entry.itemId}-${run.past.length}`}
          item={item}
          card={card}
          today={store.today}
          retry={entry.retry}
          inputRef={inputRef}
          onGrade={answer}
          header={(revealed) => (
            <div className="card-head">
              <SubjectBadge id={card.subjectId} />
              <p>
                <strong>{chapter?.name}</strong>
                <small>{entry.retry ? 'Encore une fois' : typeLabel(card.type, subjectKind)}</small>
              </p>
              {revealed && (
                <IconButton
                  icon="crayon"
                  label="Modifier cette fiche"
                  onClick={() => {
                    paused = { key, run };
                    navigate(`/fiches/${card.id}`);
                  }}
                />
              )}
            </div>
          )}
        />
      </main>
    </div>
  );
}
