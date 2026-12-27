/*
 * La création de fiches avec Claude, en trois étapes :
 * coller le cours, coller la réponse de Claude, vérifier les fiches avant de les enregistrer.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { buildPrompt } from '../claude/prompt';
import { readReply } from '../claude/readReply';
import { Button, ExternalLink, Link } from '../components/Button';
import { CardSummary } from '../components/CardSummary';
import { SelectField, TextField } from '../components/forms';
import { Icon } from '../components/Icon';
import { Notices } from '../components/Notices';
import { Screen, Title } from '../components/Screen';
import { toast, toastProblem } from '../components/Toast';
import { db } from '../data/db';
import {
  draftStatus,
  EMPTY_DRAFT,
  isDraftEmpty,
  type Draft,
  type DraftCard,
} from '../data/draft';
import { clearDraft, getDraft, saveDeck, saveDraft } from '../data/repo';
import { useStore, type Store } from '../data/store';
import { duplicateKey } from '../domain/cards';
import { isSubjectId, SUBJECTS, subjectInfo, usesLatex } from '../domain/subjects';
import type { CardContent } from '../domain/types';
import { plural } from '../domain/words';
import { checkCard, tidyCard } from '../domain/validate';
import { copyText, pasteText } from '../platform/clipboard';
import { protectStorage } from '../platform/device';
import { leaveTo, type Place } from '../router';
import { EditContent } from './CardEditor';
import { SubjectChips } from './Review';

/** Le point de départ demandé par l'adresse : une matière, un chapitre ou un cours enregistré. */
function draftFor(query: URLSearchParams, store: Store): Draft {
  const course = store.courses.find((c) => c.id === query.get('cours'));
  const chapter = store.chapterById.get(course?.chapterId ?? query.get('chapitre') ?? '');
  const subject = chapter?.subjectId ?? query.get('matiere');
  return {
    ...EMPTY_DRAFT,
    subjectId: isSubjectId(subject) ? subject : null,
    chapterId: chapter?.id ?? null,
    course: course?.text ?? '',
    courseId: course?.id ?? null,
  };
}

function chapterName(draft: Draft, store: Store): string {
  const known = draft.chapterId ? store.chapterById.get(draft.chapterId) : undefined;
  return known?.name ?? draft.newChapter.trim();
}

export function CreateScreen({ place }: { place: Place }) {
  const store = useStore();
  const [wanted] = useState(() => draftFor(place.query, store));
  const [saved, setSaved] = useState<Draft | null | undefined>(undefined);
  const [chosen, setChosen] = useState<Draft | null>(null);

  useEffect(() => {
    void getDraft<Draft>(db).then((draft) => {
      const resumable = draft && !isDraftEmpty(draft) ? { ...EMPTY_DRAFT, ...draft } : null;
      const isSame =
        !wanted.courseId &&
        (wanted.chapterId
          ? wanted.chapterId === resumable?.chapterId
          : !wanted.subjectId || wanted.subjectId === resumable?.subjectId);
      if (!resumable) setChosen(wanted);
      else if (isSame) setChosen(resumable);
      setSaved(resumable);
    });
  }, [wanted]);

  if (chosen) return <Wizard initial={chosen} editing={place.segments[1]} />;
  if (!saved) return null;

  const name = chapterName(saved, store) || 'Nouveau chapitre';
  return (
    <Screen title="Une création est déjà en cours" back="/" backLabel="Fermer">
      <div className="panel">
        <p>
          <strong>{name}</strong>
          {saved.subjectId && <> en {subjectInfo(saved.subjectId).name.toLocaleLowerCase('fr-FR')}</>}
          <br />
          {draftStatus(saved)}
        </p>
      </div>
      <div className="stack">
        <Button onClick={() => setChosen(saved)}>La reprendre</Button>
        <Button
          look="secondaire"
          onClick={() => {
            void clearDraft(db);
            setChosen(wanted);
          }}
        >
          L’effacer et en commencer une autre
        </Button>
      </div>
    </Screen>
  );
}

/** Garde la création en cours dans la base, sans attendre que l'on touche « Enregistrer ». */
function useDraft(initial: Draft) {
  const [draft, setDraft] = useState(initial);
  const latest = useRef(initial);
  const stored = useRef(initial);

  const flush = useCallback(() => {
    if (stored.current === latest.current) return;
    stored.current = latest.current;
    void (isDraftEmpty(latest.current) ? clearDraft(db) : saveDraft(db, latest.current));
  }, []);

  const update = useCallback((patch: Partial<Draft>) => {
    latest.current = { ...latest.current, ...patch };
    setDraft(latest.current);
  }, []);

  useEffect(() => {
    const timer = setTimeout(flush, 400);
    return () => clearTimeout(timer);
  }, [draft, flush]);

  useEffect(() => {
    // iOS peut fermer l'appli dès qu'on la quitte pour ouvrir Claude.
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  /** À appeler quand les fiches sont enregistrées : le brouillon ne doit pas revenir. */
  const forget = useCallback(() => {
    stored.current = latest.current;
  }, []);

  return { draft, update, forget };
}

type Update = (patch: Partial<Draft>) => void;

interface StepProps {
  draft: Draft;
  update: Update;
}

function Wizard({ initial, editing }: { initial: Draft; editing?: string }) {
  const { draft, update, forget } = useDraft(initial);
  /** Faux si Safari a refusé la copie : la demande est alors affichée, à copier à la main. */
  const [copied, setCopied] = useState(true);
  const edited = draft.cards.find((card) => card.id === editing);

  if (edited && draft.subjectId) {
    return (
      <EditContent
        key={edited.id}
        content={edited.content}
        subjectId={draft.subjectId}
        back="/creer"
        backLabel="Aperçu"
        onSave={(content) =>
          update({
            cards: draft.cards.map((card) =>
              card === edited ? { ...card, content, selected: true, duplicate: false } : card,
            ),
          })
        }
        onDelete={() => update({ cards: draft.cards.filter((card) => card !== edited) })}
      />
    );
  }

  const step = draft.subjectId ? draft.step : 'cours';
  switch (step) {
    case 'cours':
      return <CourseStep draft={draft} update={update} onCopy={setCopied} />;
    case 'claude':
      return <ReplyStep draft={draft} update={update} copied={copied} onCopy={setCopied} />;
    case 'apercu':
      return <PreviewStep draft={draft} update={update} onSaved={forget} />;
  }
}

const STEPS: { id: Draft['step']; label: string }[] = [
  { id: 'cours', label: 'Cours' },
  { id: 'claude', label: 'Claude' },
  { id: 'apercu', label: 'Aperçu' },
];

function StepScreen({
  step,
  title,
  draft,
  update,
  footer,
  children,
}: StepProps & { step: Draft['step']; title: string; footer: ReactNode; children: ReactNode }) {
  const position = STEPS.findIndex(({ id }) => id === step);
  const previous = STEPS[position - 1];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  return (
    <Screen
      title={title}
      back="/"
      backLabel={previous?.label ?? 'Fermer'}
      onBack={previous && (() => update({ step: previous.id }))}
      subject={draft.subjectId ?? undefined}
      heading={
        <>
          <ol className="stepper" aria-label="Étapes">
            {STEPS.map(({ id, label }, index) => (
              <li
                key={id}
                className={index < position ? 'is-done' : ''}
                aria-current={index === position ? 'step' : undefined}
              >
                <span>{index < position ? <Icon name="coche" size={16} /> : index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <Title>{title}</Title>
        </>
      }
      footer={footer}
    >
      {children}
    </Screen>
  );
}

const PASTE_REFUSED = 'Appuie longuement dans le champ, puis choisis « Coller ».';

/* Étape 1 ------------------------------------------------------------- */

const NEW_CHAPTER = '';
/** Au-delà, la réponse de Claude risque d'être coupée. */
const LONG_COURSE = 25_000;

function CourseStep({ draft, update, onCopy }: StepProps & { onCopy: (copied: boolean) => void }) {
  const store = useStore();
  const [asked, setAsked] = useState(false);
  const { subjectId, course } = draft;
  const chapters = store.chapters.filter((chapter) => chapter.subjectId === subjectId);
  const words = course.trim() ? course.trim().split(/\s+/).length : 0;

  const name = chapterName(draft, store);
  const missing = [
    ...(subjectId ? [] : ['Choisis une matière.']),
    ...(subjectId && !name ? ['Donne un nom au chapitre.'] : []),
    ...(course.trim() ? [] : ['Colle ton cours.']),
  ];

  const next = async () => {
    setAsked(true);
    if (missing.length > 0 || !subjectId) return;
    const copied = await copyText(buildPrompt({ subjectId, chapterName: name, course }));
    onCopy(copied);
    if (copied) toast('Demande copiée');
    update({ step: 'claude' });
  };

  return (
    <StepScreen
      step="cours"
      title="Colle ton cours"
      draft={draft}
      update={update}
      footer={
        <>
          <Notices look="bad" messages={asked ? missing : []} />
          <Button icon="copier" onClick={() => void next()}>
            Copier la demande pour Claude
          </Button>
        </>
      }
    >
      <SubjectChips
        legend="Matière"
        subjects={SUBJECTS.map(({ id }) => id)}
        value={subjectId}
        onChange={(id) => {
          if (id === 'toutes' || id === subjectId) return;
          update({ subjectId: id, chapterId: null, cards: [] });
        }}
      />
      {chapters.length > 0 && (
        <SelectField
          label="Chapitre"
          value={draft.chapterId ?? NEW_CHAPTER}
          options={[
            { value: NEW_CHAPTER, label: 'Nouveau chapitre' },
            ...chapters.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          onChange={(value) => update({ chapterId: value || null, cards: [] })}
        />
      )}
      {subjectId && !draft.chapterId && (
        <TextField
          label={chapters.length > 0 ? 'Nom du nouveau chapitre' : 'Nom du chapitre'}
          value={draft.newChapter}
          onChange={(newChapter) => update({ newChapter })}
        />
      )}
      <div className="with-button">
        <TextField
          label="Texte du cours"
          hint={
            words > 0
              ? `${words.toLocaleString('fr-FR')} ${words > 1 ? 'mots' : 'mot'}`
              : 'Claude s’appuiera uniquement sur ce texte.'
          }
          value={course}
          multiline
          long
          onChange={(text) => update({ course: text, courseId: text.trim() ? draft.courseId : null })}
        />
        <Button
          look="secondaire"
          icon="coller"
          onClick={() =>
            void pasteText().then((text) => {
              if (text?.trim()) update({ course: text, courseId: null });
              else toastProblem(PASTE_REFUSED);
            })
          }
        >
          {words > 0 ? 'Remplacer par le texte copié' : 'Coller mon cours'}
        </Button>
      </div>
      {course.length > LONG_COURSE && (
        <p className="notice notice-warn">
          Ce cours est long. Tu auras des fiches plus complètes en le collant en plusieurs fois,
          partie par partie.
        </p>
      )}
    </StepScreen>
  );
}

/* Étape 2 ------------------------------------------------------------- */

function ReplyStep({
  draft,
  update,
  copied,
  onCopy,
}: StepProps & { copied: boolean; onCopy: (copied: boolean) => void }) {
  const store = useStore();
  const [error, setError] = useState('');
  const subjectId = draft.subjectId!;
  const { kind } = subjectInfo(subjectId);
  const prompt = buildPrompt({
    subjectId,
    chapterName: chapterName(draft, store),
    course: draft.course,
  });

  const check = (reply: string) => {
    // Cette réponse a déjà été lue : on garde les fiches, avec leurs corrections.
    if (draft.cards.length > 0) {
      update({ step: 'apercu' });
      return;
    }
    const result = readReply(reply, kind);
    if (!result.ok) {
      setError(result.message);
      update({ reply });
      return;
    }
    const inChapter = store.cards.filter((card) => card.chapterId === draft.chapterId);
    update({
      reply,
      step: 'apercu',
      cards: toDraftCards(result.cards, inChapter, usesLatex(kind)),
      incomplete: result.incomplete,
      repaired: result.repairs > 0,
    });
  };

  const paste = async () => {
    const text = await pasteText();
    if (text?.trim()) check(text);
    else toastProblem(PASTE_REFUSED);
  };

  return (
    <StepScreen
      step="claude"
      title="Demande tes fiches à Claude"
      draft={draft}
      update={update}
      footer={
        <>
          <Notices look="bad" messages={error ? [error] : []} />
          {draft.reply.trim() ? (
            <Button onClick={() => check(draft.reply)}>
              {draft.cards.length > 0 ? 'Revenir à mes fiches' : 'Vérifier la réponse'}
            </Button>
          ) : (
            <Button icon="coller" onClick={() => void paste()}>
              Coller la réponse de Claude
            </Button>
          )}
        </>
      }
    >
      {!copied && (
        <div className="notice notice-warn">
          <p>
            La copie automatique n’a pas marché. Touche le texte ci-dessous, puis choisis « Tout
            sélectionner » et « Copier ».
          </p>
          <textarea className="copy-by-hand" readOnly rows={6} value={prompt} aria-label="Demande à copier" />
        </div>
      )}
      <ol className="numbered">
        <li>
          Ouvre Claude, colle la demande dans une nouvelle conversation et envoie-la.
          <div className="stack">
            <ExternalLink href="https://claude.ai/new">Ouvrir Claude</ExternalLink>
            <Button
              look="discret"
              icon="copier"
              onClick={() =>
                void copyText(prompt).then((done) => {
                  onCopy(done);
                  if (done) toast('Demande copiée');
                })
              }
            >
              Copier encore la demande
            </Button>
          </div>
        </li>
        <li>Attends la fin de sa réponse, puis touche « Copier » sur le bloc de code.</li>
        <li>
          Reviens ici et colle sa réponse. Si tu quittes l’appli entre-temps, tu retrouveras tout.
        </li>
      </ol>
      <TextField
        label="Réponse de Claude"
        value={draft.reply}
        multiline
        long
        onChange={(reply) => {
          setError('');
          update({ reply, cards: [] });
        }}
      />
      {draft.reply.trim() && (
        <Button
          look="discret"
          icon="corbeille"
          onClick={() => {
            setError('');
            update({ reply: '', cards: [] });
          }}
        >
          Effacer cette réponse
        </Button>
      )}
    </StepScreen>
  );
}

function toDraftCards(
  contents: readonly CardContent[],
  known: readonly CardContent[],
  latex: boolean,
): DraftCard[] {
  const seen = new Set(known.map(duplicateKey));
  return contents.map((content) => {
    const key = duplicateKey(content);
    const duplicate = seen.has(key);
    seen.add(key);
    return {
      id: crypto.randomUUID(),
      content,
      duplicate,
      selected: !duplicate && checkCard(content, latex).problems.length === 0,
    };
  });
}

/* Étape 3 ------------------------------------------------------------- */

function PreviewStep({ draft, update, onSaved }: StepProps & { onSaved: () => void }) {
  const store = useStore();
  const [saving, setSaving] = useState(false);
  const subjectId = draft.subjectId!;
  const latex = usesLatex(subjectInfo(subjectId).kind);
  const rows = draft.cards.map((card) => ({ card, ...checkCard(card.content, latex) }));
  const usable = rows.filter(({ problems }) => problems.length === 0);
  const selected = usable.filter(({ card }) => card.selected);
  const allSelected = selected.length === usable.length;

  const select = (ids: ReadonlySet<string>, value: boolean) =>
    update({
      cards: draft.cards.map((card) => (ids.has(card.id) ? { ...card, selected: value } : card)),
    });

  const save = async () => {
    setSaving(true);
    try {
      const chapterId = await saveDeck(db, {
        subjectId,
        chapterId: draft.chapterId,
        newChapter: chapterName(draft, store),
        course: draft.courseId ? '' : draft.course,
        courseTitle: titleOf(draft.course),
        contents: selected.map(({ card }) => tidyCard(card.content, latex)),
      });
      onSaved();
      protectStorage();
      toast(`${plural(selected.length, 'fiche')} ${selected.length > 1 ? 'enregistrées' : 'enregistrée'}`);
      leaveTo(`/chapitres/${chapterId}`);
    } catch {
      setSaving(false);
      toastProblem('L’enregistrement a échoué. Réessaie.');
    }
  };

  const quiz = draft.cards.filter((card) => card.content.type === 'qcm').length;
  const other = draft.cards.length - quiz;
  const summary = [
    other > 0 && plural(other, 'fiche'),
    quiz > 0 && `${plural(quiz, 'question')} de QCM`,
  ].filter(Boolean);

  return (
    <StepScreen
      step="apercu"
      title="Vérifie tes fiches"
      draft={draft}
      update={update}
      footer={
        <Button disabled={saving || selected.length === 0} onClick={() => void save()}>
          {selected.length === 0
            ? 'Coche au moins une fiche'
            : `Enregistrer ${plural(selected.length, 'fiche')}`}
        </Button>
      }
    >
      <p className="lead">
        {summary.length > 0 ? (
          <>
            Claude a préparé {summary.join(' et ')}. Compare avec ton cours : touche une fiche pour la
            corriger, ou décoche celles que tu ne veux pas garder.
          </>
        ) : (
          'Il ne reste aucune fiche. Reviens à l’étape précédente pour relire la réponse de Claude.'
        )}
      </p>
      {draft.incomplete && (
        <p className="notice notice-warn">
          La réponse de Claude s’arrête avant la fin. Les fiches complètes sont ici ; pour le reste,
          refais une demande avec la partie du cours qui manque.
        </p>
      )}
      {draft.repaired && latex && (
        <p className="notice notice-warn">
          Certaines formules étaient mal écrites et ont été réparées. Vérifie-les bien.
        </p>
      )}
      {usable.length > 1 && (
        <Button
          look="discret"
          onClick={() => select(new Set(usable.map(({ card }) => card.id)), !allSelected)}
        >
          {allSelected ? 'Tout décocher' : 'Tout cocher'}
        </Button>
      )}
      <ul className="list draft-cards">
        {rows.map(({ card, problems, warnings }) => (
          <li key={card.id} className={`row ${card.selected ? '' : 'is-off'}`}>
            <label className="check">
              <input
                type="checkbox"
                checked={card.selected && problems.length === 0}
                disabled={problems.length > 0}
                aria-label={`Garder la fiche : ${card.content.question}`}
                onChange={(event) => select(new Set([card.id]), event.target.checked)}
              />
            </label>
            <Link to={`/creer/${card.id}`} className="draft-card">
              <CardSummary card={card.content} subjectId={subjectId} />
              {problems.length > 0 && (
                <span className="tag tag-bad">
                  <Icon name="alerte" size={18} /> À compléter : {problems[0]}
                </span>
              )}
              {warnings.length > 0 && (
                <span className="tag tag-warn">
                  <Icon name="alerte" size={18} /> Formule à vérifier
                </span>
              )}
              {card.duplicate && (
                <span className="tag">
                  <Icon name="copier" size={18} /> Déjà dans ce chapitre
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </StepScreen>
  );
}

const TITLE_LENGTH = 60;

/** Le début du cours sert de titre, modifiable ensuite dans le chapitre. */
function titleOf(course: string): string {
  const line = course.trim().split('\n')[0]?.trim() ?? '';
  if (line.length <= TITLE_LENGTH) return line || 'Cours';
  return `${line.slice(0, TITLE_LENGTH).replace(/\s+\S*$/, '')}…`;
}
