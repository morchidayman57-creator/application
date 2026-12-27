import { navigate } from '../router';
import { Icon, type IconName } from './Icon';

export type Tab = 'accueil' | 'reviser' | 'matieres' | 'reglages';

const TABS: { id: Tab; label: string; path: string; icon: IconName }[] = [
  { id: 'accueil', label: 'Accueil', path: '/', icon: 'accueil' },
  { id: 'reviser', label: 'Réviser', path: '/reviser', icon: 'reviser' },
  { id: 'matieres', label: 'Matières', path: '/matieres', icon: 'matieres' },
  { id: 'reglages', label: 'Réglages', path: '/reglages', icon: 'reglages' },
];

export function TabBar({ active, path: current }: { active: Tab; path: string }) {
  return (
    <nav className="tab-bar" aria-label="Menu principal">
      {TABS.map(({ id, label, path, icon }) => (
        <a
          key={id}
          href={`#${path}`}
          aria-current={id === active ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault();
            if (path === current) window.scrollTo({ top: 0, behavior: 'smooth' });
            else navigate(path);
          }}
        >
          <Icon name={icon} size={26} />
          <span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
