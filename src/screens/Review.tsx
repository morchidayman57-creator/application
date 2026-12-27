import { useMemo, useState } from 'react';
import { Button, ButtonLink, Link } from '../components/Button';
import { Segmented, Toggle } from '../components/forms';
import { Icon, type IconName } from '../components/Icon';
import { Screen, Section } from '../components/Screen';
import { SubjectBadge } from '../components/SubjectBadge';
import { useStore } from '../data/store';
import { capitalize, relativeDay } from '../domain/dates';
import { SUBJECTS, subjectInfo } from '../domain/subjects';
import type { SubjectId } from '../domain/types';
import { plural } from '../domain/words';
import { navigate, type Place } from '../router';
import type { SessionKind } from './Session';

/** L'onglet Réviser : les trois façons de travailler. */
export function Review() {
  const { program, cards, quizzes, today } = useStore();
  const left = program.remaining.length;
  const hasQuiz = cards.some((card) => card.type === 'qcm');
  return (
    <Screen title="Réviser">
      <div className="ways">
        <Way
          to={left > 0 ? '/reviser/jour' : '/'}
          icon="reviser"
          title="Programme du jour"
          text={
            left > 0
              ? `${plural(left, 'carte')} pour aujourd’hui`
              : cards.length > 0
                ? 'Terminé pour aujourd’hui'
                : 'Il se remplira avec tes premières fiches'
          }
          strong={left > 0}
        />
        <Way
          to="/entrainement"
          icon="boucle"
          title="Entraînement libre"
          text="Choisis tes chapitres et entraîne-toi quand tu veux"
        />
        <Way
          to="/qcm"
          icon="qcm"
          title="QCM"
          text={hasQuiz ? 'Des questions corrigées, avec un score' : 'Aucune question pour l’instant'}
        />
      </div>
      {quizzes.length > 0 && (
        <Section title="Derniers QCM">
          <ul className="list">
            {quizzes.slice(0, 5).map((quiz) => (
              <li key={quiz.id} className="row">
                {quiz.subjectId ? (
                  <SubjectBadge id={quiz.subjectId} />
                ) : (
                  <span className="badge badge-neutral">
                    <Icon name="qcm" size={22} />
                  </span>
                )}
                <span className="row-text">
                  <strong>{quiz.subjectId ? subjectInfo(quiz.subjectId).name : 'Plusieurs matières'}</strong>
                  <small>{capitalize(relativeDay(quiz.date, today))}</small>
                </span>
                <span className="score">
                  {quiz.correct}/{quiz.total}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Screen>
  );
}

function Way({
  to,
  icon,
  title,
  text,
  strong = false,
}: {
  to: string;
  icon: IconName;
  title: string;
  text: string;
  strong?: boolean;
}) {
  return (
    <Link to={to} className={`way ${strong ? 'way-strong' : ''}`}>
      <Icon name={icon} size={28} />
      <span className="row-text">
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <Icon name="suivant" size={20} />
    </Link>
  );
}

const ALL = 0;

const COUNTS: Record<'entrainement' | 'qcm', readonly number[]> = {
  entrainement: [10, 20, 40, ALL],
  qcm: [5, 10, 20, ALL],
};

/** Choix des chapitres et du nombre de cartes, avant un entraînement ou un QCM. */
export function Pick({ kind, place }: { kind: Exclude<SessionKind, 'jour'>; place: Place }) {
  const { items, chapters, cardById } = useStore();
  const wantedChapter = place.query.get('chapitre');
  const isQuiz = kind === 'qcm';
  const word = isQuiz ? 'question' : 'carte';

  const countByChapter = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (isQuiz && cardById.get(item.cardId)?.type !== 'qcm') continue;
      counts.set(item.chapterId, (counts.get(item.chapterId) ?? 0) + 1);
    }
    return counts;
  }, [items, cardById, isQuiz]);

  const available = chapters.filter((chapter) => countByChapter.has(chapter.id));
  const subjects = SUBJECTS.filter(({ id }) => available.some((c) => c.subjectId === id));

  const [subject, setSubject] = useState<SubjectId | 'toutes'>(
    () =>
      available.find((c) => c.id === wantedChapter)?.subjectId ??
      (subjects.length === 1 ? subjects[0]!.id : 'toutes'),
  );
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    () => new Set(wantedChapter ? [wantedChapter] : available.map((c) => c.id)),
  );
  const [count, setCount] = useState(COUNTS[kind][1]!);

  const visible = available.filter((c) => subject === 'toutes' || c.subjectId === subject);
  const selected = visible.filter((c) => chosen.has(c.id));
  const total = selected.reduce((sum, c) => sum + (countByChapter.get(c.id) ?? 0), 0);
  const asked = count === ALL ? total : Math.min(count, total);
  const title = isQuiz ? 'QCM' : 'Entraînement libre';

  if (available.length === 0) {
    return (
      <Screen title={title} back="/reviser" backLabel="Réviser">
        <p className="lead">
          {isQuiz
            ? 'Tu n’as pas encore de question de QCM. Claude en prépare avec tes fiches, et tu peux aussi en écrire toi-même dans un chapitre.'
            : 'Tu n’as pas encore de fiche. Crée tes premières fiches pour pouvoir t’entraîner.'}
        </p>
        <ButtonLink to="/creer">Créer des fiches</ButtonLink>
      </Screen>
    );
  }

  const start = () => {
    const query = new URLSearchParams({ c: selected.map((c) => c.id).join(',') });
    if (count !== ALL) query.set('n', String(count));
    // La séance prend la place de cet écran : en la quittant, on revient d'où l'on venait.
    navigate(`/${kind}/seance?${query}`, { replace: true });
  };

  return (
    <Screen
      title={title}
      back="/reviser"
      backLabel="Réviser"
      footer={
        <Button disabled={total === 0} onClick={start}>
          {total === 0
            ? 'Choisis un chapitre'
            : `Commencer (${plural(asked, word)})`}
        </Button>
      }
    >
      {subjects.length > 1 && (
        <SubjectChips
          legend="Matière"
          subjects={subjects.map((s) => s.id)}
          value={subject}
          withAll
          onChange={(next) => {
            setSubject(next);
            // Changer de matière sélectionne d'office tous ses chapitres.
            setChosen(new Set(available.map((c) => c.id)));
          }}
        />
      )}
      <fieldset className="field">
        <legend>Chapitres</legend>
        <div className="panel toggles">
          {visible.map((chapter) => (
            <Toggle
              key={chapter.id}
              look="case"
              label={chapter.name}
              detail={[
                subject === 'toutes' && subjectInfo(chapter.subjectId).name,
                plural(countByChapter.get(chapter.id) ?? 0, word),
              ]
                .filter(Boolean)
                .join(', ')}
              checked={chosen.has(chapter.id)}
              onChange={(checked) => {
                const next = new Set(chosen);
                if (checked) next.add(chapter.id);
                else next.delete(chapter.id);
                setChosen(next);
              }}
            />
          ))}
        </div>
      </fieldset>
      <Segmented
        legend={isQuiz ? 'Nombre de questions' : 'Nombre de cartes'}
        options={COUNTS[kind].map((value) => ({
          value,
          label: value === ALL ? 'Toutes' : String(value),
        }))}
        value={count}
        onChange={setCount}
      />
    </Screen>
  );
}

interface SubjectChipsProps<T> {
  legend: string;
  subjects: readonly SubjectId[];
  value: T;
  withAll?: boolean;
  onChange: (value: SubjectId | 'toutes') => void;
}

export function SubjectChips({
  legend,
  subjects,
  value,
  withAll = false,
  onChange,
}: SubjectChipsProps<SubjectId | 'toutes' | null>) {
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div className="chips">
        {withAll && (
          <label className="chip">
            <input
              type="radio"
              name={legend}
              checked={value === 'toutes'}
              onChange={() => onChange('toutes')}
            />
            <span>Toutes</span>
          </label>
        )}
        {subjects.map((id) => (
          <label key={id} className="chip" data-subject={id}>
            <input
              type="radio"
              name={legend}
              checked={value === id}
              onChange={() => onChange(id)}
            />
            <span>{subjectInfo(id).name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
