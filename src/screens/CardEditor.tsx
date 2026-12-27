import { useState } from 'react';
import { Button, IconButton, Link } from '../components/Button';
import { CardForm, CardPreview, typeHelp } from '../components/CardForm';
import { Icon } from '../components/Icon';
import { Notices } from '../components/Notices';
import { Screen } from '../components/Screen';
import { Confirm } from '../components/Sheet';
import { toast } from '../components/Toast';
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
  const [problems, setProblems] = useState<string[]>([]);
  const [asking, setAsking] = useState<'supprimer' | 'quitter' | null>(null);
  const changed = JSON.stringify(content) !== JSON.stringify(start);

  const save = async () => {
    const tidy = tidyCard(content, latex);
    const check = checkCard(tidy, latex);
    setProblems(check.problems);
    if (check.problems.length > 0) return;
    await onSave(tidy);
    goBack(back);
  };

  return (
    <Screen
      title={typeLabel(content.type, kind)}
      back={back}
      backLabel={backLabel}
      onBack={changed ? () => setAsking('quitter') : undefined}
      subject={subjectId}
      action={
        <IconButton
          icon="corbeille"
          label="Supprimer cette fiche"
          onClick={() => setAsking('supprimer')}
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
      {asking === 'supprimer' && (
        <Confirm
          title="Supprimer cette fiche ?"
          confirm="Supprimer la fiche"
          onClose={() => setAsking(null)}
          onConfirm={() => {
            onDelete();
            goBack(back);
          }}
        >
          <p>On ne peut pas revenir en arrière.</p>
        </Confirm>
      )}
      {asking === 'quitter' && (
        <ConfirmLeaving onLeave={() => goBack(back)} onClose={() => setAsking(null)} />
      )}
    </Screen>
  );
}

function ConfirmLeaving({ onLeave, onClose }: { onLeave: () => void; onClose: () => void }) {
  return (
    <Confirm
      title="Quitter sans enregistrer ?"
      confirm="Quitter sans enregistrer"
      onClose={onClose}
      onConfirm={onLeave}
    >
      <p>Ce que tu viens d’écrire sera perdu.</p>
    </Confirm>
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
  const [content, setContent] = useState(() => emptyContent(type));
  const [problems, setProblems] = useState<string[]>([]);
  const [start, setStart] = useState(content);
  const [leaving, setLeaving] = useState(false);
  const { kind } = subjectInfo(chapter.subjectId);
  const latex = usesLatex(kind);
  const back = `/chapitres/${chapter.id}`;
  const showTypes = () => navigate(`${back}/nouvelle`, { replace: true });

  const save = async (another: boolean) => {
    const tidy = tidyCard(content, latex);
    const check = checkCard(tidy, latex);
    setProblems(check.problems);
    if (check.problems.length > 0) return;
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
      onBack={() => (content === start ? showTypes() : setLeaving(true))}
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
      {leaving && <ConfirmLeaving onLeave={showTypes} onClose={() => setLeaving(false)} />}
    </Screen>
  );
}
