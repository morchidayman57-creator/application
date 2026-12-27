import type { ReactNode } from 'react';

const SHAPES = {
  accueil: <path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.2v-5.2H9.2V20H5a1 1 0 0 1-1-1z" />,
  reviser: (
    <>
      <rect x="4" y="8.5" width="13" height="11" rx="2" />
      <path d="M7.5 8.5V6.8A1.8 1.8 0 0 1 9.3 5H18a2 2 0 0 1 2 2v7.2a1.8 1.8 0 0 1-1.8 1.8H17" />
    </>
  ),
  matieres: (
    <path d="M6.5 4H17a1.5 1.5 0 0 1 1.5 1.5v13A1.5 1.5 0 0 1 17 20H6.5zM4 8h2.5M4 12h2.5M4 16h2.5M10 8.5h5M10 12h5" />
  ),
  reglages: (
    <>
      <path d="M4 7h8.5M17.5 7H20M4 12h2.5M11.5 12H20M4 17h6.5M15.5 17H20" />
      <circle cx="15" cy="7" r="2.3" />
      <circle cx="9" cy="12" r="2.3" />
      <circle cx="13" cy="17" r="2.3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  retour: <path d="M14.5 5.5 8 12l6.5 6.5" />,
  suivant: <path d="M9.5 5.5 16 12l-6.5 6.5" />,
  fermer: <path d="m6 6 12 12M18 6 6 18" />,
  annuler: <path d="m8.5 5.5-4 4 4 4M4.5 9.5H14a5 5 0 0 1 0 10h-3" />,
  boucle: (
    <path d="M5 12a7 7 0 0 1 12-4.9L19.5 9.5M19.5 5v4.5H15M19 12a7 7 0 0 1-12 4.9L4.5 14.5M4.5 19v-4.5H9" />
  ),
  coche: <path d="m5 12.5 5 5L19 7" />,
  son: (
    <path d="M4 10v4h3.3L12 18V6L7.3 10zM15.3 9.3a3.8 3.8 0 0 1 0 5.4M18 6.8a7.4 7.4 0 0 1 0 10.4" />
  ),
  crayon: (
    <path d="m4.8 19.2 1-4L16 5a1.6 1.6 0 0 1 2.3 0L19 5.7a1.6 1.6 0 0 1 0 2.3L8.8 18.2zM14 7l3 3" />
  ),
  corbeille: (
    <path d="M5 7h14M9.8 7V5.5a1 1 0 0 1 1-1h2.4a1 1 0 0 1 1 1V7M7 7l.8 11.2a1.5 1.5 0 0 0 1.5 1.4h5.4a1.5 1.5 0 0 0 1.5-1.4L17 7M10.3 11v5M13.7 11v5" />
  ),
  copier: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M5.5 15.5h-.2a1 1 0 0 1-.8-1V6A1.5 1.5 0 0 1 6 4.5h8.5a1 1 0 0 1 1 .8v.2" />
    </>
  ),
  coller: (
    <>
      <path d="M8.5 5.5H7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-11a2 2 0 0 0-2-2h-1.5" />
      <rect x="8.5" y="3.5" width="7" height="4" rx="1.3" />
      <path d="M9 12h6M9 15.5h4" />
    </>
  ),
  partager: (
    <path d="M12 14V4M8.5 7.5 12 4l3.5 3.5M8 10.5H6.5A1.5 1.5 0 0 0 5 12v6.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V12a1.5 1.5 0 0 0-1.5-1.5H16" />
  ),
  importer: (
    <path d="M12 4v10.5M8.5 11 12 14.5l3.5-3.5M5 15.5v3A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-3" />
  ),
  calendrier: (
    <>
      <rect x="4.5" y="5.5" width="15" height="14.5" rx="2" />
      <path d="M4.5 10h15M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  alerte: (
    <path d="M10.7 4.8 3.4 17.5a1.5 1.5 0 0 0 1.3 2.3h14.6a1.5 1.5 0 0 0 1.3-2.3L13.3 4.8a1.5 1.5 0 0 0-2.6 0zM12 9.5v4M12 16.4v.1" />
  ),
  externe: (
    <path d="M13.5 5H19v5.5M19 5l-8.5 8.5M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14" />
  ),
  aide: (
    <>
      <circle cx="12" cy="12" r="8.3" />
      <path d="M9.8 9.7a2.3 2.3 0 1 1 3.4 2.1c-.8.5-1.2.9-1.2 1.7M12 16.4v.1" />
    </>
  ),
  livre: (
    <path d="M5 6a2 2 0 0 1 2-2h11.5a.5.5 0 0 1 .5.5v15a.5.5 0 0 1-.5.5H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6" />
  ),
  qcm: (
    <>
      <circle cx="6.5" cy="7" r="2" />
      <circle cx="6.5" cy="17" r="2" />
      <path d="M12 7h8M12 17h8M12 12h5" />
    </>
  ),
  installer: (
    <>
      <rect x="5" y="5" width="14" height="14" rx="3.5" />
      <path d="M12 8.8v6.4M8.8 12h6.4" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SHAPES[name]}
    </svg>
  );
}
