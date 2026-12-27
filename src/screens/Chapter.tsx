import { useState } from 'react';
import { Button, ButtonLink, IconButton, Link } from '../components/Button';
import { CardSummary } from '../components/CardSummary';
import { TextField, Toggle } from '../components/forms';
import { Icon } from '../components/Icon';
import { ProgressBar, ProgressLegend } from '../components/ProgressBar';
import { Screen, Section } from '../components/Screen';
import { Confirm } from '../components/Sheet';
import { toast } from '../components/Toast';
import { useUnsaved } from '../components/Unsaved';
import { db } from '../data/db';
import {
  deleteChapter,
  deleteCourse,
  renameChapter,
  setExamMode,
  updateCourse,
} from '../data/repo';
import { useStore } from '../data/store';
import { formatWithYear, relativeDay, toDayKey } from '../domain/dates';
import { progressOf } from '../domain/stats';
import { subjectInfo, typeLabel, TYPES_BY_KIND } from '../domain/subjects';
import type { Card, CardType, Chapter, Course } from '../domain/types';
import { goBack } from '../router';
import { Missing } from './Subjects';

export function ChapterPage({ id }: { id: string }) {
  const { chapterById } = useStore();
  const chapter = chapterById.get(id);
  return chapter ? <ChapterContent chapter={chapter} /> : <Missing what="Chapitre introuvable" />;
}

function ChapterContent({ chapter }: { chapter: Chapter }) {
  const { cards, items, courses, exams, today } = useStore();
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { id, subjectId } = chapter;
  const subject = subjectInfo(subjectId);
  const mine = cards.filter((card) => card.chapterId === id);
  const texts = courses.filter((course) => course.chapterId === id);
  const progress = progressOf(items.filter((item) => item.chapterId === id));
  const exam = exams.find((e) => e.subjectId === subjectId);
  const hasQuiz = mine.some((card) => card.type === 'qcm');
  const create = `/creer?matiere=${subjectId}&chapitre=${id}`;
  const write = `/chapitres/${id}/nouvelle`;

  return (
    <Screen
      title={chapter.name}
      back={`/matieres/${subjectId}`}
      backLabel={subject.name}
      subject={subjectId}
      action={
        <IconButton icon="crayon" label="Renommer le chapitre" onClick={() => setRenaming(true)} />
      }
    >
      {renaming && <Rename chapter={chapter} onClose={() => setRenaming(false)} />}

      {mine.length > 0 && (
        <div className="panel chapter-summary">
          <ProgressBar progress={progress} />
          <ProgressLegend />
          <div className="button-pair">
            <ButtonLink to={`/entrainement?chapitre=${id}`}>S’entraîner</ButtonLink>
            {hasQuiz && <ButtonLink to={`/qcm?chapitre=${id}`}>Faire un QCM</ButtonLink>}
          </div>
        </div>
      )}

      {exam && (
        <div className="panel toggles">
          <Toggle
            label="Contrôle bientôt"
            detail={`Répartir ces cartes jusqu’au contrôle (${relativeDay(exam.date, today)})`}
            checked={chapter.examMode}
            onChange={(checked) => void setExamMode(db, id, checked)}
          />
        </div>
      )}

      <Section title={mine.length > 0 ? `Fiches (${mine.length})` : 'Fiches'}>
        {mine.length === 0 ? (
          <>
            <p className="section-text">
              Ce chapitre est vide. Colle ton cours pour que Claude prépare les fiches, ou écris-les
              toi-même.
            </p>
            <div className="stack">
              <ButtonLink to={create}>Créer des fiches avec Claude</ButtonLink>
              <ButtonLink to={write} look="secondaire">
                Écrire une fiche
              </ButtonLink>
            </div>
          </>
        ) : (
          <>
            <div className="button-pair">
              <ButtonLink to={create} look="secondaire" icon="plus">
                Avec Claude
              </ButtonLink>
              <ButtonLink to={write} look="secondaire" icon="plus">
                À la main
              </ButtonLink>
            </div>
            <CardList cards={mine} />
          </>
        )}
      </Section>

      {texts.length > 0 && (
        <Section title="Cours enregistrés">
          <ul className="list">
            {texts.map((course) => (
              <li key={course.id}>
                <Link to={`/cours/${course.id}`} className="row">
                  <Icon name="livre" />
                  <span className="row-text">
                    <strong>{course.title}</strong>
                    <small>Ajouté le {formatWithYear(toDayKey(new Date(course.createdAt)))}</small>
                  </span>
                  <Icon name="suivant" size={20} />
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Button look="discret" icon="corbeille" onClick={() => setDeleting(true)}>
        Supprimer ce chapitre
      </Button>
      {deleting && (
        <Confirm
          title={`Supprimer « ${chapter.name} » ?`}
          confirm="Supprimer le chapitre"
          onClose={() => setDeleting(false)}
          onConfirm={() => {
            void deleteChapter(db, id);
            toast('Chapitre supprimé');
            goBack(`/matieres/${subjectId}`);
          }}
        >
          <p>
            {mine.length > 0 || texts.length > 0
              ? 'Ses fiches, ses cours et ses résultats seront effacés de ton iPhone. On ne peut pas revenir en arrière.'
              : 'Il ne contient aucune fiche.'}
          </p>
        </Confirm>
      )}
    </Screen>
  );
}

function Rename({ chapter, onClose }: { chapter: Chapter; onClose: () => void }) {
  const [name, setName] = useState(chapter.name);
  return (
    <form
      className="panel inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        void renameChapter(db, chapter.id, name);
        onClose();
      }}
    >
      <TextField label="Nom du chapitre" value={name} onChange={setName} />
      <div className="button-pair">
        <Button look="secondaire" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          Renommer
        </Button>
      </div>
    </form>
  );
}

function CardList({ cards }: { cards: Card[] }) {
  const { kind } = subjectInfo(cards[0]!.subjectId);
  const [filter, setFilter] = useState<CardType | 'toutes'>('toutes');
  const types = TYPES_BY_KIND[kind].filter((type) => cards.some((card) => card.type === type));
  const shown = cards.filter((card) => filter === 'toutes' || card.type === filter);

  return (
    <>
      {types.length > 1 && (
        <div className="chips chips-scroll" role="group" aria-label="Filtrer les fiches">
          {(['toutes', ...types] as const).map((type) => (
            <label key={type} className="chip">
              <input
                type="radio"
                name="type-de-fiche"
                checked={filter === type}
                onChange={() => setFilter(type)}
              />
              <span>{type === 'toutes' ? 'Toutes' : typeLabel(type, kind)}</span>
            </label>
          ))}
        </div>
      )}
      <ul className="list">
        {shown.map((card) => (
          <li key={card.id}>
            <Link to={`/fiches/${card.id}`} className="row card-row">
              <CardSummary card={card} subjectId={card.subjectId} />
              <Icon name="suivant" size={20} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export function CoursePage({ id }: { id: string }) {
  const { courses, chapterById } = useStore();
  const course = courses.find((c) => c.id === id);
  const chapter = course && chapterById.get(course.chapterId);
  if (!course || !chapter) return <Missing what="Cours introuvable" />;
  return <CourseContent course={course} chapter={chapter} />;
}

function CourseContent({ course, chapter }: { course: Course; chapter: Chapter }) {
  const { id } = course;
  const back = `/chapitres/${chapter.id}`;
  const [title, setTitle] = useState(course.title);
  const [text, setText] = useState(course.text);
  const [deleting, setDeleting] = useState(false);
  const changed = title !== course.title || text !== course.text;
  const { onBack, question } = useUnsaved(changed, () => goBack(back));
  return (
    <Screen
      title={course.title}
      back={back}
      backLabel={chapter.name}
      onBack={onBack}
      subject={chapter.subjectId}
      action={
        <IconButton icon="corbeille" label="Supprimer ce cours" onClick={() => setDeleting(true)} />
      }
      footer={
        changed ? (
          <Button
            disabled={!title.trim()}
            onClick={() => {
              void updateCourse(db, id, { title: title.trim(), text });
              setTitle(title.trim());
              toast('Cours enregistré');
            }}
          >
            Enregistrer
          </Button>
        ) : (
          <ButtonLink
            to={`/creer?matiere=${chapter.subjectId}&chapitre=${chapter.id}&cours=${id}`}
            look="secondaire"
          >
            Refaire des fiches avec ce cours
          </ButtonLink>
        )
      }
    >
      <TextField label="Titre" value={title} onChange={setTitle} />
      <TextField label="Texte du cours" value={text} onChange={setText} multiline long />
      {deleting && (
        <Confirm
          title="Supprimer ce cours ?"
          confirm="Supprimer le cours"
          onClose={() => setDeleting(false)}
          onConfirm={() => {
            void deleteCourse(db, id);
            toast('Cours supprimé');
            goBack(back);
          }}
        >
          <p>Les fiches déjà créées à partir de ce cours restent dans le chapitre.</p>
        </Confirm>
      )}
      {question}
    </Screen>
  );
}
