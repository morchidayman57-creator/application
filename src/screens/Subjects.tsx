import { useMemo, useState } from 'react';
import { Button, ButtonLink, Link } from '../components/Button';
import { TextField, Toggle } from '../components/forms';
import { Icon } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { Screen, Section, Title } from '../components/Screen';
import { SubjectBadge } from '../components/SubjectBadge';
import { db } from '../data/db';
import { addChapter, setExamDate, setExamMode } from '../data/repo';
import { useStore } from '../data/store';
import { capitalize, daysBetween, formatLong, isDayKey, relativeDay } from '../domain/dates';
import { atStartOfDay, forecastExam, type Exam, type ForecastDay } from '../domain/plan';
import { progressOf } from '../domain/stats';
import { SUBJECTS, subjectInfo } from '../domain/subjects';
import type { SubjectId } from '../domain/types';
import { plural } from '../domain/words';

export function Subjects() {
  const { chapters, exams, today } = useStore();
  return (
    <Screen title="Matières">
      <ul className="subject-tiles">
        {SUBJECTS.map(({ id, name }) => {
          const count = chapters.filter((chapter) => chapter.subjectId === id).length;
          const exam = exams.find((e) => e.subjectId === id);
          return (
            <li key={id}>
              <Link to={`/matieres/${id}`} className="subject-tile">
                <span data-subject={id} className="subject-tile-inner">
                  <SubjectBadge id={id} large />
                  <strong>{name}</strong>
                  <small>
                    {count === 0 ? 'Aucun chapitre' : plural(count, 'chapitre')}
                  </small>
                  {exam && <small>Contrôle {relativeDay(exam.date, today)}</small>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <ButtonLink to="/creer">Créer des fiches avec Claude</ButtonLink>
    </Screen>
  );
}

export function SubjectPage({ id }: { id: SubjectId }) {
  const { subjects, chapters, items, today } = useStore();
  const { name, examTitle } = subjectInfo(id);
  const state = subjects.find((subject) => subject.id === id);
  const mine = chapters.filter((chapter) => chapter.subjectId === id);
  const examDate = state?.examDate ?? null;

  return (
    <Screen
      title={name}
      back="/matieres"
      backLabel="Matières"
      subject={id}
      heading={
        <div className="subject-heading">
          <SubjectBadge id={id} large />
          <Title>{name}</Title>
        </div>
      }
      footer={<ButtonLink to={`/creer?matiere=${id}`}>Créer des fiches avec Claude</ButtonLink>}
    >
      <Link to={`/matieres/${id}/controle`} className="row">
        <Icon name="calendrier" />
        <span className="row-text">
          <strong>{examTitle}</strong>
          <small>
            {examDate === null
              ? 'Ajouter une date'
              : examDate < today
                ? `Passé, ${relativeDay(examDate, today)}. Choisir une nouvelle date`
                : `${capitalize(formatLong(examDate))}, ${relativeDay(examDate, today)}`}
          </small>
        </span>
        <Icon name="suivant" size={20} />
      </Link>

      <Section title="Chapitres">
        {mine.length > 0 && (
          <ul className="list">
            {mine.map((chapter) => {
              const own = items.filter((item) => item.chapterId === chapter.id);
              const progress = progressOf(own);
              const count = new Set(own.map((item) => item.cardId)).size;
              return (
                <li key={chapter.id}>
                  <Link to={`/chapitres/${chapter.id}`} className="row chapter-row">
                    <span className="row-text">
                      <strong>{chapter.name}</strong>
                      <small>
                        {count === 0
                          ? 'Aucune fiche'
                          : `${plural(count, 'fiche')}, ${progress.percent} % acquis`}
                      </small>
                      {count > 0 && <ProgressBar progress={progress} />}
                    </span>
                    <Icon name="suivant" size={20} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <NewChapter subjectId={id} isFirst={mine.length === 0} />
      </Section>
    </Screen>
  );
}

function NewChapter({ subjectId, isFirst }: { subjectId: SubjectId; isFirst: boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');

  if (!open) {
    return (
      <>
        {isFirst && (
          <p className="section-text">
            Un chapitre regroupe les fiches d’un même cours. Ajoutes-en un, ou laisse Claude préparer
            les fiches à partir de ton cours.
          </p>
        )}
        <Button look="secondaire" icon="plus" onClick={() => setOpen(true)}>
          Ajouter un chapitre
        </Button>
      </>
    );
  }

  return (
    <form
      className="panel inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        void addChapter(db, subjectId, name);
        setName('');
        setOpen(false);
      }}
    >
      <TextField label="Nom du chapitre" value={name} onChange={setName} />
      <div className="button-pair">
        <Button look="secondaire" onClick={() => setOpen(false)}>
          Annuler
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          Ajouter
        </Button>
      </div>
    </form>
  );
}

/** « Contrôle bientôt » : la date, les chapitres au programme et la charge prévue. */
export function ExamPage({ id }: { id: SubjectId }) {
  const { subjects, chapters, exams, today } = useStore();
  const { name, examTitle } = subjectInfo(id);
  const saved = subjects.find((subject) => subject.id === id)?.examDate ?? null;
  const upcoming = saved !== null && saved >= today;
  const mine = chapters.filter((chapter) => chapter.subjectId === id);
  const exam = exams.find((e) => e.subjectId === id);
  const [error, setError] = useState('');

  return (
    <Screen title={examTitle} back={`/matieres/${id}`} backLabel={name} subject={id}>
      <div className="field">
        <label htmlFor="exam-date">Date</label>
        <input
          id="exam-date"
          type="date"
          min={today}
          value={upcoming ? saved : ''}
          onChange={(event) => {
            const date = event.target.value;
            if (!date) return;
            if (!isDayKey(date) || date < today) {
              setError('Cette date est déjà passée.');
              return;
            }
            setError('');
            void setExamDate(db, id, date, today);
          }}
        />
        {error && (
          <p className="notice notice-bad" role="alert">
            {error}
          </p>
        )}
        <p className="field-hint">
          {upcoming
            ? `${capitalize(formatLong(saved))}, ${relativeDay(saved, today)}.`
            : 'Touche le champ pour choisir le jour du contrôle.'}
        </p>
      </div>

      {upcoming && (
        <>
          <Section title="Contrôle bientôt">
            {mine.length === 0 ? (
              <p className="section-text">
                Ajoute d’abord un chapitre en {name.toLocaleLowerCase('fr-FR')}, puis reviens le
                sélectionner ici.
              </p>
            ) : (
              <>
                <p className="section-text">
                  Active les chapitres au programme : leurs cartes seront réparties jusqu’à la veille.
                </p>
                <div className="panel toggles">
                  {mine.map((chapter) => (
                    <Toggle
                      key={chapter.id}
                      label={chapter.name}
                      checked={chapter.examMode}
                      onChange={(checked) => void setExamMode(db, chapter.id, checked)}
                    />
                  ))}
                </div>
              </>
            )}
          </Section>
          {exam && exam.chapterIds.length > 0 && <Forecast exam={exam} />}
          <Button look="discret" onClick={() => void setExamDate(db, id, null, today)}>
            Retirer cette date
          </Button>
        </>
      )}
    </Screen>
  );
}

const WEEKDAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'narrow', timeZone: 'UTC' });
const MAX_DAYS_SHOWN = 14;

/** Le nombre de cartes prévu chaque jour, en barres. */
function Forecast({ exam }: { exam: Exam }) {
  const { items, journal, today } = useStore();
  const days = useMemo(
    () => forecastExam(atStartOfDay(items, journal, today), exam, today),
    [items, journal, exam, today],
  );
  const total = days.reduce((sum, day) => sum + day.count, 0);
  if (days.length === 0) {
    return <p className="section-text">Le contrôle est aujourd’hui. Bon courage !</p>;
  }
  if (total === 0) return null;

  const byWeek = days.length > MAX_DAYS_SHOWN;
  const bars = byWeek ? groupByWeek(days) : days;
  const max = Math.max(...bars.map((bar) => bar.count));
  // Quand il y a beaucoup de semaines, une seule date sur deux ou trois tient sous les barres.
  const labelEvery = byWeek ? Math.ceil(bars.length / 8) : 1;
  return (
    <Section title={byWeek ? 'Cartes prévues par semaine' : 'Cartes prévues par jour'}>
      <div className="panel">
        <ol className="forecast">
          {bars.map((bar, index) => (
            <li key={bar.date}>
              <span className="visually-hidden">
                {byWeek ? 'Semaine du ' : ''}
                {formatLong(bar.date)} :
              </span>
              <strong>{bar.count}</strong>
              <i style={{ height: `${(bar.count / max) * 100}%` }} aria-hidden="true" />
              <span aria-hidden="true" className={index === 0 ? 'is-today' : ''}>
                {index % labelEvery === 0 && (byWeek ? shortDate(bar.date) : dayLabel(bar.date))}
              </span>
            </li>
          ))}
        </ol>
        <p className="field-hint">
          Contrôle {relativeDay(exam.date, today)}. Le calcul est refait chaque jour : si tu en
          manques un, ses cartes sont réparties sur les suivants.
        </p>
      </div>
    </Section>
  );
}

function groupByWeek(days: readonly ForecastDay[]): ForecastDay[] {
  const first = days[0]!.date;
  const weeks: ForecastDay[] = [];
  for (const day of days) {
    const index = Math.floor(daysBetween(first, day.date) / 7);
    const week = weeks[index];
    if (week) week.count += day.count;
    else weeks.push({ ...day });
  }
  return weeks;
}

/** « L » au-dessus de « 4 » : quatorze jours tiennent ainsi sur un petit écran. */
function dayLabel(date: string): string {
  return `${WEEKDAY.format(new Date(`${date}T00:00:00Z`))}\n${Number(date.slice(8))}`;
}

function shortDate(date: string): string {
  return `${Number(date.slice(8))}/${date.slice(5, 7)}`;
}

/** Un écran pour les adresses qui ne mènent plus nulle part. */
export function Missing({ what }: { what: string }) {
  return (
    <Screen title={what} back="/matieres" backLabel="Matières">
      <p className="lead">Il a peut-être été supprimé.</p>
    </Screen>
  );
}

