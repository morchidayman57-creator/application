import { useState } from 'react';
import { Button, IconButton, Link } from '../components/Button';
import { CardForm, CardPreview, typeHelp } from '../components/CardForm';
import { Icon } from '../components/Icon';
import { Notices } from '../components/Notices';
import { Screen } from '../components/Screen';
import { Confirm } from '../components/Sheet';
import { toast } from '../components/Toast';
import { useUnsaved } from '../components/Unsaved';
import { db } from '../data/db';
import { addCards, deleteCard, updateCard } from '../data/repo';
import { useStore } from '../data/store';
import { emptyContent } from '../domain/cards';
import { subjectInfo, typeLabel, TYPES_BY_KIND, usesLatex } from '../domain/subjects';
import type { Card, CardContent, CardType, Chapter, SubjectId } from '../domain/types';
import { checkCard, plainCard, tidyCard } from '../domain/validate';
import { protectStorage } from '../platform/device';
import { goBack, navigate } from '../router';
import { Missing } from './Subjects';

export function CardPage({ id }: { id: string }) {
  const { cardById } = useStore();
  const card = cardById.get(id);
  return card ? <EditCard key={id} card={card} /> : <Missing what="Fiche introuvable" />;
}

function contentOf(card: Card): CardContent {
  const { id: _id, subjectId: _s, chapterId: _c, createdAt: _a, updatedAt: _u, ...content } = card;
  return content;
}

function EditCard({ card }: { card: Card }) {
  const { chapterById } = useStore();
  const back = `/chapitres/${card.chapterId}`;
  return (
    <EditContent
      content={contentOf(card)}
      subjectId={card.subjectId}
      back={back}
      backLabel={chapterById.get(card.chapterId)?.name}
      onSave={async (content) => {
        await updateCard(db, card.id, content);
        toast('Fiche enregistrée');
      }}
      onDelete={() => {
        void deleteCard(db, card.id);
        toast('Fiche supprimée');
      }}
    />
  );
}

/** Ce qui empêche d'enregistrer : montré après un premier essai, puis tenu à jour à chaque lettre. */
function useProblems(card: CardContent, latex: boolean) {
  const [asked, setAsked] = useState(false);
  const { problems } = checkCard(card, latex);
  const isReady = () => {
    setAsked(problems.length > 0);
    return problems.length === 0;
  };
  return { problems: asked ? problems : [], isReady };
}

interface EditContentProps {
  content: CardContent;
  subjectId: SubjectId;
  back: string;
  backLabel?: string;
  onSave: (content: CardContent) => void | Promise<void>;
  onDelete: () => void;
}

/** Modifie une fiche, enregistrée ou encore dans l'aperçu, puis revient en arrière. */
export function EditContent({
  content: saved,
  subjectId,
  back,
  backLabel,
  onSave,
  onDelete,
}: EditContentProps) {
  const { kind } = subjectInfo(subjectId);
  const latex = usesLatex(kind);
  const [start] = useState(() => plainCard(saved, latex));
  const [content, setContent] = useState(start);
  const tidy = tidyCard(content, latex);
  const { problems, isReady } = useProblems(tidy, latex);
  const [deleting, setDeleting] = useState(false);
  const changed = JSON.stringify(content) !== JSON.stringify(start);
  const { onBack, question } = useUnsaved(changed, () => goBack(back));

  const save = async () => {
    if (!isReady()) return;
    await onSave(tidy);
    goBack(back);
  };

  return (
    <Screen
      title={typeLabel(content.type, kind)}
      back={back}
      backLabel={backLabel}
      onBack={onBack}
      subject={subjectId}
      action={
        <IconButton
          icon="corbeille"
          label="Supprimer cette fiche"
          onClick={() => setDeleting(true)}
        />
      }
      footer={
        <>
          <Notices look="bad" messages={problems} />
          <Button disabled={!changed} onClick={() => void save()}>
            {changed ? 'Enregistrer' : 'Aucune modification'}
          </Button>
        </>
      }
    >
      <CardForm content={content} subjectId={subjectId} onChange={setContent} />
      <CardPreview content={content} subjectId={subjectId} />
      {deleting && (
        <Confirm
          title="Supprimer cette fiche ?"
          confirm="Supprimer la fiche"
          onClose={() => setDeleting(false)}
          onConfirm={() => {
            onDelete();
            goBack(back);
          }}
        >
          <p>On ne peut pas revenir en arrière.</p>
        </Confirm>
      )}
      {question}
    </Screen>
  );
}

export function NewCardPage({ chapterId, type }: { chapterId: string; type?: string }) {
  const { chapterById } = useStore();
  const chapter = chapterById.get(chapterId);
  if (!chapter) return <Missing what="Chapitre introuvable" />;
  const known = TYPES_BY_KIND[subjectInfo(chapter.subjectId).kind].find((t) => t === type);
  return known ? (
    <NewCard key={known} chapter={chapter} type={known} />
  ) : (
    <ChooseType chapter={chapter} />
  );
}

function ChooseType({ chapter }: { chapter: Chapter }) {
  const { kind } = subjectInfo(chapter.subjectId);
  return (
    <Screen
      title="Quelle fiche veux-tu écrire ?"
      back={`/chapitres/${chapter.id}`}
      backLabel={chapter.name}
      subject={chapter.subjectId}
    >
      <ul className="list">
        {TYPES_BY_KIND[kind].map((type) => (
          <li key={type}>
            <Link to={`/chapitres/${chapter.id}/nouvelle/${type}`} replace className="row">
              <span className="row-text">
                <strong>{typeLabel(type, kind)}</strong>
                <small>{typeHelp(type, kind)}</small>
              </span>
              <Icon name="suivant" size={20} />
            </Link>
          </li>
        ))}
      </ul>
    </Screen>
  );
}

function NewCard({ chapter, type }: { chapter: Chapter; type: CardType }) {
  const { kind } = subjectInfo(chapter.subjectId);
  const latex = usesLatex(kind);
  const [content, setContent] = useState(() => emptyContent(type));
  const tidy = tidyCard(content, latex);
  const { problems, isReady } = useProblems(tidy, latex);
  const [start, setStart] = useState(content);
  const back = `/chapitres/${chapter.id}`;
  const { onBack, question } = useUnsaved(content !== start, () =>
    navigate(`${back}/nouvelle`, { replace: true }),
  );

  const save = async (another: boolean) => {
    if (!isReady()) return;
    await addCards(db, chapter, [tidy]);
    protectStorage();
    toast('Fiche enregistrée');
    if (!another) {
      goBack(back);
      return;
    }
    // Le verbe et le temps servent souvent plusieurs fois de suite.
    const { question, tense } = content;
    const next = { ...emptyContent(type), ...(type === 'conjugaison' ? { question, tense } : {}) };
    setStart(next);
    setContent(next);
    window.scrollTo(0, 0);
  };

  return (
    <Screen
      title={typeLabel(type, kind)}
      back={back}
      backLabel="Types de fiches"
      onBack={onBack}
      subject={chapter.subjectId}
      footer={
        <>
          <Notices look="bad" messages={problems} />
          <div className="button-pair">
            <Button look="secondaire" onClick={() => void save(true)}>
              Enregistrer et continuer
            </Button>
            <Button onClick={() => void save(false)}>Enregistrer</Button>
          </div>
        </>
      }
    >
      <CardForm content={content} subjectId={chapter.subjectId} onChange={setContent} />
      <CardPreview content={content} subjectId={chapter.subjectId} />
      {question}
    </Screen>
  );
}
