import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, ButtonLink, IconButton, Link } from '../components/Button';
import { Icon } from '../components/Icon';
import { ProgressBar, ProgressLegend } from '../components/ProgressBar';
import { Section } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { SubjectBadge } from '../components/SubjectBadge';
import { db } from '../data/db';
import { draftStatus, isDraftEmpty, type Draft } from '../data/draft';
import { getDraft, updateSettings } from '../data/repo';
import { useStore } from '../data/store';
import {
  addDays,
  capitalize,
  daysBetween,
  formatLong,
  formatWithYear,
  relativeDay,
  toDayKey,
} from '../domain/dates';
import { planDay, upcomingExams, type Exam } from '../domain/plan';
import { isBackupDue } from '../domain/settings';
import { progressOf, streakOf, weekOf } from '../domain/stats';
import { SUBJECTS, subjectInfo } from '../domain/subjects';
import type { DayKey, Item, SubjectId } from '../domain/types';
import { plural } from '../domain/words';
import { isAppleMobile, useIsInstalled } from '../platform/device';
import { useBackup } from './useBackup';

export function Home() {
  const { cards, today } = useStore();
  const hasCards = cards.length > 0;
  return (
    <div className="screen home">
      <NotebookDate today={today} />
      <main>
        <InstallCard />
        <DraftBanner />
        {hasCards ? (
          <>
            <DayPack />
            <Streak />
          </>
        ) : (
          <FirstSteps />
        )}
        <Exams />
        {hasCards && <SubjectsProgress />}
      </main>
      <BackupReminder />
    </div>
  );
}

/** Le haut d'une page de cahier : la date, soulignée en rouge sur les grands carreaux. */
function NotebookDate({ today }: { today: DayKey }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <header className="notebook">
      <h1 ref={ref} tabIndex={-1}>
        <span>{capitalize(formatLong(today))}</span>
      </h1>
    </header>
  );
}

function countBySubject(items: readonly Item[]): { id: SubjectId; count: number }[] {
  return SUBJECTS.map(({ id }) => ({
    id,
    count: items.filter((item) => item.subjectId === id).length,
  })).filter(({ count }) => count > 0);
}

/** Le paquet de fiches du jour. Chaque tranche de couleur est une matière. */
function DayPack() {
  const { program, items, subjects, chapters, settings, today } = useStore();
  const { remaining, done } = program;

  const next = useMemo(() => {
    const tomorrow = addDays(today, 1);
    const count = planDay({
      items,
      exams: upcomingExams(subjects, chapters, tomorrow),
      newPerDay: settings.newPerDay,
      today: tomorrow,
    }).length;
    if (count > 0) return `Demain : ${plural(count, 'carte')}.`;
    const dates = items.flatMap((item) => (item.due && item.due > today ? [item.due] : [])).sort();
    return dates[0] ? `Prochaines cartes ${relativeDay(dates[0], today)}.` : '';
  }, [items, subjects, chapters, settings.newPerDay, today]);

  if (remaining.length === 0) {
    return (
      <section className="pack">
        <div className="pack-top">
          <p className="pack-done">
            <Icon name="coche" size={30} />
            {done > 0 ? 'C’est fini pour aujourd’hui' : 'Rien à réviser aujourd’hui'}
          </p>
          <p className="pack-text">
            {done > 0 && `${plural(done, 'carte')} ${done > 1 ? 'révisées' : 'révisée'}. `}
            {next}
          </p>
          <ButtonLink to="/entrainement" look="secondaire">
            S’entraîner encore
          </ButtonLink>
        </div>
      </section>
    );
  }

  const parts = countBySubject(remaining);
  return (
    <section className="pack">
      <div className="pack-top">
        <h2 className="pack-count">
          <strong>{remaining.length}</strong>
          <span>
            {remaining.length > 1 ? 'cartes à réviser' : 'carte à réviser'}
            <br />
            aujourd’hui
          </span>
        </h2>
        <ul className="pack-subjects">
          {parts.map(({ id, count }) => (
            <li key={id} data-subject={id}>
              {subjectInfo(id).name} <strong>{count}</strong>
            </li>
          ))}
        </ul>
        <ButtonLink to="/reviser/jour">{done > 0 ? 'Continuer' : 'Commencer'}</ButtonLink>
      </div>
      <div className="pack-edges" aria-hidden="true">
        {parts.map(({ id, count }) => (
          <span key={id} data-subject={id} style={{ height: 6 + Math.min(count, 24) / 2 }} />
        ))}
      </div>
    </section>
  );
}

function Streak() {
  const { days, today } = useStore();
  const { count, doneToday } = streakOf(days, today);
  return (
    <section className="streak" aria-label="Série de jours">
      <p>
        <strong>{count === 0 ? 'Ta série' : plural(count, 'jour')}</strong>
        <span>
          {count === 0
            ? 'commence à ta première carte'
            : doneToday
              ? 'd’affilée'
              : 'd’affilée. Révise aujourd’hui pour continuer.'}
        </span>
      </p>
      <ol className="week">
        {weekOf(days, today).map((day) => (
          <li
            key={day.date}
            className={`${day.active ? 'is-active' : ''} ${day.isToday ? 'is-today' : ''} ${day.isFuture ? 'is-future' : ''}`}
            aria-label={`${formatLong(day.date)} : ${day.active ? 'révisé' : day.isFuture ? 'à venir' : 'pas révisé'}`}
          >
            <span>{day.letter}</span>
            <i>{day.active && <Icon name="coche" size={16} />}</i>
          </li>
        ))}
      </ol>
    </section>
  );
}

const SHORT_MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });

function Exams() {
  const { exams, cards } = useStore();
  if (exams.length === 0) {
    if (cards.length === 0) return null;
    return (
      <Section title="Prochains contrôles">
        <Link to="/matieres" className="row row-empty">
          <Icon name="calendrier" />
          <span>Ajoute une date de contrôle dans une matière</span>
          <Icon name="suivant" size={20} />
        </Link>
      </Section>
    );
  }
  return (
    <Section title="Prochains contrôles">
      <ul className="list">
        {exams.map((exam) => (
          <li key={exam.subjectId}>
            <ExamRow exam={exam} />
          </li>
        ))}
      </ul>
    </Section>
  );
}

function ExamRow({ exam }: { exam: Exam }) {
  const { today, items } = useStore();
  const { examTitle } = subjectInfo(exam.subjectId);
  const [, month = '1', day = '1'] = exam.date.split('-');
  const left = daysBetween(today, exam.date);
  const inExam = items.filter((item) => exam.chapterIds.includes(item.chapterId));
  const { percent } = progressOf(inExam);
  return (
    <Link
      to={`/matieres/${exam.subjectId}/controle`}
      className={`row exam-row ${left <= 3 ? 'is-soon' : ''}`}
    >
      <span className="day-tile" data-subject={exam.subjectId} aria-hidden="true">
        <strong>{Number(day)}</strong>
        <small>{SHORT_MONTH.format(new Date(Date.UTC(2000, Number(month) - 1, 1)))}</small>
      </span>
      <span className="row-text">
        <strong>{examTitle}</strong>
        <small>
          {capitalize(formatLong(exam.date))}, {relativeDay(exam.date, today)}
        </small>
        <small>
          {exam.chapterIds.length === 0
            ? 'Choisis les chapitres au programme'
            : `${plural(exam.chapterIds.length, 'chapitre')}, ${percent} % acquis`}
        </small>
      </span>
      <Icon name="suivant" size={20} />
    </Link>
  );
}

function SubjectsProgress() {
  const { items } = useStore();
  const rows = SUBJECTS.map(({ id, name }) => ({
    id,
    name,
    progress: progressOf(items.filter((item) => item.subjectId === id)),
  })).filter(({ progress }) => progress.total > 0);
  return (
    <Section title="Progression">
      <div className="panel progress-panel">
        <ul>
          {rows.map(({ id, name, progress }) => (
            <li key={id} data-subject={id}>
              <Link to={`/matieres/${id}`} className="progress-row">
                <SubjectBadge id={id} />
                <span className="progress-text">
                  <span>
                    <strong>{name}</strong>
                    <small>
                      {progress.learned} sur {progress.total}
                    </small>
                  </span>
                  <ProgressBar progress={progress} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <ProgressLegend />
      </div>
    </Section>
  );
}

function FirstSteps() {
  return (
    <section className="index-card first-steps">
      <h2>Prépare tes premières fiches</h2>
      <ol className="numbered">
        <li>Tu colles un cours dans l’appli.</li>
        <li>Claude le transforme en fiches et en QCM.</li>
        <li>Tu révises un peu chaque jour : l’appli choisit les bonnes cartes.</li>
      </ol>
      <div className="stack">
        <ButtonLink to="/creer">Créer des fiches avec Claude</ButtonLink>
        <ButtonLink to="/matieres" look="discret">
          Je préfère les écrire moi-même
        </ButtonLink>
      </div>
    </section>
  );
}

let installHidden = false;

/** Visible seulement dans Safari sur iPhone, tant que l'appli n'est pas installée. */
function InstallCard() {
  const installed = useIsInstalled();
  const [hidden, setHidden] = useState(installHidden);
  if (!isAppleMobile || installed || hidden) return null;
  return (
    <section className="notice notice-info install">
      <h2>Installe d’abord l’appli</h2>
      <p>
        Une fois installée, elle a son propre espace de rangement : les fiches créées ici, dans
        Safari, n’y apparaîtraient pas.
      </p>
      <ol className="numbered">
        <li>
          Touche le bouton Partager <Icon name="partager" size={20} />. Il est parfois caché derrière
          les trois petits points.
        </li>
        <li>Choisis « Sur l’écran d’accueil ».</li>
        <li>Touche « Ajouter », puis ouvre l’appli avec sa nouvelle icône.</li>
      </ol>
      <IconButton
        icon="fermer"
        label="Masquer ce conseil"
        className="quiet"
        onClick={() => {
          installHidden = true;
          setHidden(true);
        }}
      />
    </section>
  );
}

function DraftBanner() {
  const { chapterById } = useStore();
  const draft = useLiveQuery(() => getDraft<Draft>(db));
  if (!draft || isDraftEmpty(draft)) return null;
  const name =
    (draft.chapterId && chapterById.get(draft.chapterId)?.name) ||
    draft.newChapter ||
    'Nouveau chapitre';
  return (
    <Link to="/creer" className="row draft-row">
      <Icon name="crayon" />
      <span className="row-text">
        <strong>Reprendre : {name}</strong>
        <small>{draftStatus(draft)}</small>
      </span>
      <Icon name="suivant" size={20} />
    </Link>
  );
}

function BackupReminder() {
  const { settings, cards, today } = useStore();
  const { save, download, refused } = useBackup();
  if (!isBackupDue(settings, cards.length > 0, today)) return null;
  const later = () => void updateSettings(db, { backupSnoozedOn: today });
  return (
    <Sheet title="Pense à ta sauvegarde" onClose={later}>
      <div className="sheet-text">
        <p>
          {settings.lastBackupAt
            ? `La dernière date du ${formatWithYear(toDayKey(new Date(settings.lastBackupAt)))}.`
            : 'Tu n’en as pas encore fait.'}{' '}
          C’est le seul moyen de retrouver tes fiches si l’appli est supprimée ou si tu changes
          d’iPhone.
        </p>
        {isAppleMobile && <p>Dans la fenêtre qui s’ouvre, choisis « Enregistrer dans Fichiers ».</p>}
      </div>
      <div className="stack">
        {refused ? (
          <Button onClick={() => void download()}>Télécharger le fichier</Button>
        ) : (
          <Button icon="partager" onClick={() => void save()}>
            Sauvegarder maintenant
          </Button>
        )}
        <Button look="secondaire" onClick={later}>
          Plus tard
        </Button>
      </div>
    </Sheet>
  );
}
