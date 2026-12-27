import { useEffect, useState, type ReactNode } from 'react';
import { guardBack } from '../router';
import { Confirm } from './Sheet';

/**
 * Évite de perdre ce qui vient d'être écrit : si quelque chose a changé, une confirmation est
 * demandée avant de quitter, avec le bouton retour comme avec le geste « retour » de l'iPhone.
 */
export function useUnsaved(
  changed: boolean,
  leave: () => void,
): { onBack: () => void; question: ReactNode } {
  const [asking, setAsking] = useState(false);
  useEffect(() => (changed ? guardBack(() => setAsking(true)) : undefined), [changed]);

  return {
    onBack: () => (changed ? setAsking(true) : leave()),
    question: asking && (
      <Confirm
        title="Quitter sans enregistrer ?"
        confirm="Quitter sans enregistrer"
        onClose={() => setAsking(false)}
        onConfirm={leave}
      >
        <p>Ce que tu viens d’écrire sera perdu.</p>
      </Confirm>
    ),
  };
}
