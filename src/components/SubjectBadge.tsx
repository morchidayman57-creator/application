import { subjectInfo } from '../domain/subjects';
import type { SubjectId } from '../domain/types';

/** La petite fiche colorée qui représente une matière. */
export function SubjectBadge({ id, large = false }: { id: SubjectId; large?: boolean }) {
  return (
    <span className={`badge ${large ? 'badge-large' : ''}`} data-subject={id} aria-hidden="true">
      {subjectInfo(id).glyph}
    </span>
  );
}
