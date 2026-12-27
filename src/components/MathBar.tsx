import { SNIPPETS, type Snippet } from '../domain/snippets';
import type { SubjectKind } from '../domain/types';

interface MathBarProps {
  kind: SubjectKind;
  onInsert: (snippet: Snippet) => void;
}

export function MathBar({ kind, onInsert }: MathBarProps) {
  return (
    <div className="math-bar" role="toolbar" aria-label="Symboles de formules">
      {SNIPPETS[kind].map((snippet) => (
        <button
          key={snippet.name}
          type="button"
          aria-label={snippet.name}
          // Sans cela, toucher un symbole ferait disparaître le clavier.
          onPointerDown={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onInsert(snippet)}
        >
          {snippet.label}
        </button>
      ))}
    </div>
  );
}
