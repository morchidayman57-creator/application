/*
 * Le formulaire d'une fiche. Il sert à créer une fiche à la main, à modifier une fiche
 * enregistrée et à corriger une fiche proposée par Claude.
 */
import { hasSteps } from '../domain/cards';
import { subjectInfo, usesLatex } from '../domain/subjects';
import type { CardContent, CardType, SubjectId, SubjectKind, Unit } from '../domain/types';
import { checkCard, tidyCard } from '../domain/validate';
import { Button, IconButton } from './Button';
import { Answer, Question } from './CardFace';
import { ListField, TextField } from './forms';
import { Icon } from './Icon';
import { Notices } from './Notices';
import { Rich } from './Rich';

interface CardFormProps {
  content: CardContent;
  subjectId: SubjectId;
  onChange: (content: CardContent) => void;
}

export function CardForm({ content, subjectId, onChange }: CardFormProps) {
  const { kind, lang, language } = subjectInfo(subjectId);
  const latex = usesLatex(kind);
  const math = latex ? kind : undefined;
  const set = (patch: Partial<CardContent>) => onChange({ ...content, ...patch });

  const text = (
    field: 'question' | 'answer' | 'hint' | 'note' | 'tense' | 'person',
    label: string,
    options: Partial<Parameters<typeof TextField>[0]> = {},
  ) => (
    <TextField
      label={label}
      value={content[field]}
      onChange={(value) => set({ [field]: value })}
      math={math}
      multiline
      {...options}
    />
  );

  const accepted = (
    <ListField
      legend={`Autres réponses acceptées en ${language}`}
      hint="Facultatif. Par exemple un synonyme, ou la phrase sans contraction."
      itemLabel="Réponse"
      addLabel="Ajouter une réponse"
      values={content.accepted}
      lang={lang}
      onChange={(values) => set({ accepted: values })}
    />
  );

  const steps = hasSteps(content.type) && (
    <ListField
      legend={content.type === 'methode' ? 'Étapes' : 'Correction, étape par étape'}
      hint="Une idée par étape : elles apparaîtront l’une après l’autre."
      itemLabel="Étape"
      addLabel="Ajouter une étape"
      multiline
      values={content.steps}
      math={math}
      onChange={(values) => set({ steps: values })}
    />
  );

  switch (content.type) {
    case 'formule':
      return (
        <>
          {text('question', 'À quoi sert cette formule ?', {
            placeholder: 'Calculer l’aire d’un disque',
          })}
          {text('answer', 'Formule', {
            multiline: false,
            formula: true,
            hint: 'Écris-la simplement, ou touche un symbole pour l’insérer.',
          })}
          {kind === 'sciences' && (
            <UnitsField units={content.units} onChange={(units) => set({ units })} />
          )}
          {text('note', 'Explication (facultatif)')}
        </>
      );
    case 'equation':
      return (
        <>
          {text('question', 'Question', { placeholder: 'Combustion complète du méthane' })}
          <TextField
            label="Équation chimique"
            hint="Par exemple : CH4 + 2 O2 -> CO2 + 2 H2O. Les indices, les charges et la flèche se mettent en forme tout seuls."
            value={content.answer}
            math={content.answer.includes('$') ? math : undefined}
            exact
            onChange={(value) => set({ answer: value })}
          />
          {text('note', 'Explication (facultatif)')}
        </>
      );
    case 'methode':
      return (
        <>
          {text('question', 'Question', { placeholder: 'Comment résoudre…' })}
          {steps}
          {text('answer', 'À retenir (facultatif)')}
        </>
      );
    case 'exercice':
    case 'application':
      return (
        <>
          {text('question', 'Énoncé')}
          {steps}
          {text('answer', content.type === 'application' ? 'Résultat avec son unité' : 'Résultat')}
          {text('note', 'Remarque (facultatif)')}
        </>
      );
    case 'vocabulaire':
      return (
        <>
          {text('question', `Mot ou expression en ${language}`, {
            multiline: false,
            lang,
            hint: kind === 'langue' && lang === 'es' ? 'Avec son article : la playa.' : undefined,
          })}
          {text('answer', 'Traduction en français', { multiline: false })}
          {text('note', 'Phrase d’exemple (facultatif)', { lang })}
          {accepted}
        </>
      );
    case 'conjugaison':
      return (
        <>
          {text('question', 'Verbe à l’infinitif', { multiline: false, lang })}
          {text('tense', 'Temps', { multiline: false, placeholder: 'présent' })}
          {text('person', 'Personne', { multiline: false, lang })}
          {text('answer', 'Forme conjuguée', { multiline: false, lang })}
          {text('note', 'Remarque (facultatif)')}
        </>
      );
    case 'trou':
      return (
        <>
          {text('question', 'Phrase entière', {
            multiline: false,
            lang,
            hint: 'Le mot à trouver sera caché automatiquement.',
          })}
          {text('answer', 'Mot à trouver', { multiline: false, lang })}
          {text('hint', 'Indice (facultatif)', {
            multiline: false,
            placeholder: 'infinitif, temps…',
          })}
          {text('note', 'Traduction (facultatif)')}
          {accepted}
        </>
      );
    case 'ecrit':
      return (
        <>
          {text('question', 'Question', { placeholder: 'Traduis : « J’ai faim. »' })}
          {text('answer', `Réponse en ${language}`, { multiline: false, lang })}
          {text('note', 'Remarque (facultatif)')}
          {accepted}
        </>
      );
    case 'qcm':
      return (
        <>
          {text('question', 'Question')}
          {text('answer', 'Bonne réponse', { multiline: false })}
          <ListField
            legend="Mauvaises réponses"
            itemLabel="Mauvaise réponse"
            addLabel="Ajouter une mauvaise réponse"
            values={content.distractors}
            math={math}
            max={5}
            onChange={(values) => set({ distractors: values })}
          />
          {text('note', 'Explication (facultatif)')}
        </>
      );
    default:
      return (
        <>
          {text('question', 'Question')}
          {text('answer', 'Réponse')}
          {text('note', 'Exemple ou explication (facultatif)')}
        </>
      );
  }
}

function UnitsField({ units, onChange }: { units: Unit[]; onChange: (units: Unit[]) => void }) {
  const edit = (index: number, patch: Partial<Unit>) =>
    onChange(units.map((unit, i) => (i === index ? { ...unit, ...patch } : unit)));
  return (
    <fieldset className="field">
      <legend>Unités</legend>
      {units.map((unit, index) => (
        <div key={index} className="unit-row">
          <input
            aria-label={`Symbole ${index + 1}`}
            placeholder="U"
            value={unit.symbol}
            autoCapitalize="none"
            autoCorrect="off"
            onChange={(event) => edit(index, { symbol: event.target.value })}
          />
          <input
            aria-label={`Grandeur ${index + 1}`}
            placeholder="tension"
            value={unit.quantity}
            autoCapitalize="none"
            onChange={(event) => edit(index, { quantity: event.target.value })}
          />
          <input
            aria-label={`Unité ${index + 1}`}
            placeholder="volt (V)"
            value={unit.unit}
            autoCapitalize="none"
            onChange={(event) => edit(index, { unit: event.target.value })}
          />
          <IconButton
            icon="fermer"
            label={`Retirer l’unité ${index + 1}`}
            className="quiet"
            onClick={() => onChange(units.filter((_, i) => i !== index))}
          />
        </div>
      ))}
      <Button
        look="discret"
        icon="plus"
        onClick={() => onChange([...units, { symbol: '', quantity: '', unit: '' }])}
      >
        Ajouter une unité
      </Button>
    </fieldset>
  );
}

/** La fiche telle qu'elle apparaîtra, avec ce qu'il reste à corriger. */
export function CardPreview({ content, subjectId }: Omit<CardFormProps, 'onChange'>) {
  const latex = usesLatex(subjectInfo(subjectId).kind);
  const card = tidyCard(content, latex);
  const { warnings } = checkCard(card, latex);
  const isEmpty = !card.question && !card.answer && card.steps.length === 0;
  if (isEmpty) return null;
  return (
    <section className="preview" aria-label="Aperçu de la fiche">
      <h2>Aperçu</h2>
      <Notices look="warn" messages={warnings} />
      <div className="index-card">
        <Question card={card} subjectId={subjectId} />
        <hr />
        <Answer card={card} subjectId={subjectId} />
        {card.type === 'qcm' && card.distractors.length > 0 && (
          <WrongChoices values={card.distractors} latex={latex} />
        )}
      </div>
    </section>
  );
}

function WrongChoices({ values, latex }: { values: string[]; latex: boolean }) {
  return (
    <ul className="wrong-choices" aria-label="Mauvaises réponses">
      {values.map((value, index) => (
        <li key={index}>
          <Icon name="fermer" size={18} />
          <Rich text={value} latex={latex} />
        </li>
      ))}
    </ul>
  );
}

const TYPE_HELP: Record<CardType, string> = {
  formule: 'À connaître par cœur',
  definition: 'Un mot, une propriété ou un théorème',
  methode: 'Les étapes à suivre, une par une',
  exercice: 'Un énoncé et sa correction détaillée',
  equation: 'Une réaction chimique équilibrée',
  application: 'Un calcul avec ses unités et sa correction',
  vocabulaire: 'Un mot et sa traduction, dans les deux sens',
  conjugaison: 'Un verbe, un temps, une personne',
  trou: 'Une phrase avec un mot à retrouver',
  ecrit: 'Une phrase à traduire par écrit',
  qcm: 'Une question avec plusieurs réponses proposées',
};

/** Une courte explication de chaque type, pour choisir sans se tromper. */
export function typeHelp(type: CardType, kind: SubjectKind): string {
  if (type === 'definition' && kind === 'langue') return 'Une règle, avec un exemple';
  return TYPE_HELP[type];
}
