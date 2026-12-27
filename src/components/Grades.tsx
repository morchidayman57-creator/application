import { useRef } from 'react';
import { daysBetween, intervalLabel } from '../domain/dates';
import { review } from '../domain/sm2';
import type { DayKey, Grade, Schedule } from '../domain/types';

const GRADES: { id: Grade; label: string }[] = [
  { id: 'again', label: 'À revoir' },
  { id: 'hard', label: 'Difficile' },
  { id: 'good', label: 'Bien' },
  { id: 'easy', label: 'Facile' },
];

/** Temps pendant lequel un double appui sur « Voir la réponse » ne compte pas comme une note. */
const DOUBLE_TAP_MS = 300;

interface GradesProps {
  schedule: Schedule;
  today: DayKey;
  /** La carte revient après une erreur : on demande seulement si c'est su, cette fois. */
  retry: boolean;
  /** Proposition de l'appli après une réponse écrite. */
  suggested?: Grade;
  onGrade: (grade: Grade) => void;
}

export function Grades({ schedule, today, retry, suggested, onGrade }: GradesProps) {
  const shownAt = useRef(performance.now());
  const choices = retry ? GRADES.filter(({ id }) => id === 'again' || id === 'good') : GRADES;

  return (
    <div className="grades" role="group" aria-label="Ta réponse était…">
      {choices.map(({ id, label }) => {
        const { due } = review(schedule, id, today);
        const next =
          id === 'again'
            ? 'encore une fois'
            : retry
              ? 'c’est su'
              : intervalLabel(due ? daysBetween(today, due) : 0);
        return (
          <button
            key={id}
            type="button"
            className={`grade grade-${id} ${id === suggested ? 'is-suggested' : ''}`}
            onClick={() => {
              if (performance.now() - shownAt.current > DOUBLE_TAP_MS) onGrade(id);
            }}
          >
            <strong>{label}</strong>
            <small>{next}</small>
          </button>
        );
      })}
    </div>
  );
}
