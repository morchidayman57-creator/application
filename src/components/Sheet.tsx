import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Un panneau qui monte du bas de l'écran, près du pouce. */
export function Sheet({ title, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Le titre plutôt que le premier bouton : aucune action n'est mise en avant à l'ouverture.
    heading.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className="sheet-content">
        <h2 ref={heading} id={titleId} tabIndex={-1}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string;
  confirm: string;
  onConfirm: () => void;
  onClose: () => void;
  children?: ReactNode;
}

/** Demande confirmation avant une action que l'on ne peut pas annuler. */
export function Confirm({ title, confirm, onConfirm, onClose, children }: ConfirmProps) {
  return (
    <Sheet title={title} onClose={onClose}>
      {children && <div className="sheet-text">{children}</div>}
      <div className="stack">
        <Button look="danger" onClick={onConfirm}>
          {confirm}
        </Button>
        <Button look="secondaire" onClick={onClose}>
          Annuler
        </Button>
      </div>
    </Sheet>
  );
}
