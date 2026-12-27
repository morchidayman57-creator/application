import { useEffect, useRef, type ReactNode } from 'react';
import type { SubjectId } from '../domain/types';
import { goBack } from '../router';
import { Icon } from './Icon';

interface ScreenProps {
  title: string;
  /** Écran de repli du bouton retour. Absent sur les quatre écrans principaux. */
  back?: string;
  backLabel?: string;
  /** Remplace l'action du bouton retour, par exemple pour demander confirmation. */
  onBack?: () => void;
  /** Donne la couleur de la matière à tout l'écran. */
  subject?: SubjectId;
  /** Bouton en haut à droite. */
  action?: ReactNode;
  /** Remplace le grand titre par un en-tête particulier. */
  heading?: ReactNode;
  /** Boutons toujours visibles en bas, à portée de pouce. */
  footer?: ReactNode;
  children: ReactNode;
}

export function Screen({
  title,
  back,
  backLabel = 'Retour',
  onBack,
  subject,
  action,
  heading,
  footer,
  children,
}: ScreenProps) {
  return (
    <div className={`screen ${footer ? 'has-footer' : ''}`} data-subject={subject}>
      {back !== undefined && (
        <div className="top-bar">
          <button type="button" className="back" onClick={onBack ?? (() => goBack(back))}>
            <Icon name="retour" />
            <span>{backLabel}</span>
          </button>
          {action}
        </div>
      )}
      <main>
        {heading ?? <Title>{title}</Title>}
        {children}
      </main>
      {footer && <footer className="actions">{footer}</footer>}
    </div>
  );
}

/** Le titre reçoit le focus à l'arrivée : VoiceOver annonce ainsi le nouvel écran. */
export function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <h1 ref={ref} tabIndex={-1}>
      {children}
    </h1>
  );
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="section">
      <div className="section-head">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}
