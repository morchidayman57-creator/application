import type { Progress } from '../domain/stats';

/** Trois segments d'une même couleur : acquises, en cours, nouvelles. */
export function ProgressBar({ progress }: { progress: Progress }) {
  const { total, learned, learning, fresh } = progress;
  return (
    <div
      className="progress"
      role="img"
      aria-label={
        total === 0
          ? 'Aucune carte'
          : `${learned} acquises, ${learning} en cours, ${fresh} nouvelles`
      }
    >
      {learned > 0 && <span className="progress-learned" style={{ flexGrow: learned }} />}
      {learning > 0 && <span className="progress-learning" style={{ flexGrow: learning }} />}
      {(fresh > 0 || total === 0) && (
        <span className="progress-fresh" style={{ flexGrow: Math.max(1, fresh) }} />
      )}
    </div>
  );
}

export function ProgressLegend() {
  return (
    <ul className="legend">
      <li>
        <i className="progress-learned" /> acquises
      </li>
      <li>
        <i className="progress-learning" /> en cours
      </li>
      <li>
        <i className="progress-fresh" /> nouvelles
      </li>
    </ul>
  );
}
