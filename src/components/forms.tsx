import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { insertSnippet } from '../domain/snippets';
import type { SubjectKind } from '../domain/types';
import { Button, IconButton } from './Button';
import { Icon } from './Icon';
import { MathBar } from './MathBar';

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: ReactNode;
  placeholder?: string;
  /** Plusieurs lignes : la touche Entrée passe à la ligne. */
  multiline?: boolean;
  lang?: string;
  /** Ajoute la barre de symboles pour écrire des formules. */
  math?: SubjectKind;
  /** Le champ ne contient qu'une formule : pas besoin de signes $. */
  formula?: boolean;
  /** Le clavier ne doit rien corriger tout seul. */
  exact?: boolean;
  labelHidden?: boolean;
  /** Bouton placé à droite du champ. */
  aside?: ReactNode;
  /** Long texte : le champ garde une hauteur raisonnable et défile. */
  long?: boolean;
}

/** Un champ de texte qui s'agrandit avec son contenu. */
export function TextField({
  label,
  value,
  onChange,
  hint,
  placeholder,
  multiline = false,
  lang,
  math,
  formula = false,
  exact = false,
  labelHidden = false,
  aside,
  long = false,
}: TextFieldProps) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [barShown, setBarShown] = useState(false);
  const foreign = lang !== undefined;
  const asTyped = exact || foreign || math !== undefined;

  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + area.offsetHeight - area.clientHeight}px`;
  }, [value]);

  // La barre reste en place jusqu'à ce qu'un autre champ soit touché. Si elle disparaissait dès que
  // l'on quitte celui-ci, le bouton que l'on est en train de toucher se déplacerait sous le doigt.
  useEffect(() => {
    if (!barShown) return;
    const onFocusIn = ({ target }: FocusEvent) => {
      if (target === ref.current || !(target instanceof Element)) return;
      if (target.matches('input, textarea, select')) setBarShown(false);
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, [barShown]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || multiline || event.nativeEvent.isComposing) return;
    event.preventDefault();
    ref.current?.blur();
  };

  return (
    <div className={`field ${long ? 'field-long' : ''}`}>
      <label htmlFor={id} className={labelHidden ? 'visually-hidden' : undefined}>
        {label}
      </label>
      {hint && (
        <p className="field-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <div className="field-row">
        <textarea
          ref={ref}
          id={id}
          rows={long ? 6 : multiline ? 2 : 1}
          value={value}
          lang={lang}
          placeholder={placeholder}
          aria-describedby={hint ? `${id}-hint` : undefined}
          enterKeyHint={multiline ? undefined : 'done'}
          autoCapitalize={foreign || formula ? 'none' : 'sentences'}
          autoCorrect={asTyped ? 'off' : 'on'}
          spellCheck={!asTyped}
          onChange={(event) =>
            onChange(multiline ? event.target.value : event.target.value.replace(/\n+/g, ' '))
          }
          onKeyDown={onKeyDown}
          onFocus={math && (() => setBarShown(true))}
        />
        {aside}
      </div>
      {math && barShown && (
        <MathBar
          kind={math}
          onInsert={(snippet) => {
            const area = ref.current;
            if (!area) return;
            const { selectionStart: start, selectionEnd: end } = area;
            const edit = insertSnippet(value, start, end, snippet, formula);
            // Le champ est modifié tout de suite pour garder le clavier et la sélection.
            area.value = edit.text;
            area.focus();
            area.setSelectionRange(edit.selectionStart, edit.selectionEnd);
            onChange(edit.text);
          }}
        />
      )}
    </div>
  );
}

interface SelectFieldProps {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

export function SelectField({ label, options, value, onChange }: SelectFieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="select">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <Icon name="suivant" size={20} />
      </div>
    </div>
  );
}

interface ListFieldProps {
  legend: string;
  hint?: string;
  values: string[];
  onChange: (values: string[]) => void;
  /** Nom de chaque ligne : « Étape 1 », « Étape 2 »… */
  itemLabel: string;
  addLabel: string;
  multiline?: boolean;
  lang?: string;
  math?: SubjectKind;
  max?: number;
}

export function ListField({
  legend,
  hint,
  values,
  onChange,
  itemLabel,
  addLabel,
  multiline,
  lang,
  math,
  max = 20,
}: ListFieldProps) {
  return (
    <fieldset className="field list-field">
      <legend>{legend}</legend>
      {hint && <p className="field-hint">{hint}</p>}
      {values.map((value, index) => (
        <TextField
          key={index}
          label={`${itemLabel} ${index + 1}`}
          labelHidden
          placeholder={`${itemLabel} ${index + 1}`}
          value={value}
          multiline={multiline}
          lang={lang}
          math={math}
          onChange={(next) => onChange(values.map((v, i) => (i === index ? next : v)))}
          aside={
            <IconButton
              icon="fermer"
              label={`Retirer : ${itemLabel} ${index + 1}`}
              className="quiet"
              onClick={() => onChange(values.filter((_, i) => i !== index))}
            />
          }
        />
      ))}
      {values.length < max && (
        <Button look="discret" icon="plus" onClick={() => onChange([...values, ''])}>
          {addLabel}
        </Button>
      )}
    </fieldset>
  );
}

/** Montre un choix tout de suite, sans attendre qu'il soit enregistré dans la base. */
function useInstant<T>(value: T): [T, (next: T) => void] {
  const [known, setKnown] = useState(value);
  const [shown, setShown] = useState(value);
  if (known !== value) {
    setKnown(value);
    setShown(value);
  }
  return [shown, setShown];
}

interface SegmentedProps<T extends string | number> {
  legend: string;
  legendHidden?: boolean;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function Segmented<T extends string | number>({
  legend,
  legendHidden = false,
  hint,
  options,
  value,
  onChange,
}: SegmentedProps<T>) {
  const name = useId();
  const [shown, setShown] = useInstant(value);
  return (
    <fieldset className="field">
      <legend className={legendHidden ? 'visually-hidden' : undefined}>{legend}</legend>
      {hint && <p className="field-hint">{hint}</p>}
      <div className="segmented">
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={name}
              checked={option.value === shown}
              onChange={() => {
                setShown(option.value);
                onChange(option.value);
              }}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

interface ToggleProps {
  label: ReactNode;
  detail?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** « interrupteur » pour un réglage immédiat, « case » pour un choix dans une liste. */
  look?: 'interrupteur' | 'case';
  disabled?: boolean;
}

export function Toggle({
  label,
  detail,
  checked,
  onChange,
  look = 'interrupteur',
  disabled,
}: ToggleProps) {
  const [shown, setShown] = useInstant(checked);
  return (
    <label className={`toggle toggle-${look}`}>
      <span className="toggle-text">
        <span>{label}</span>
        {detail && <small>{detail}</small>}
      </span>
      <input
        type="checkbox"
        role={look === 'interrupteur' ? 'switch' : undefined}
        checked={shown}
        disabled={disabled}
        onChange={(event) => {
          setShown(event.target.checked);
          onChange(event.target.checked);
        }}
      />
    </label>
  );
}
