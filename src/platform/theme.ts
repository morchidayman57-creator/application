import { useEffect } from 'react';
import type { SubjectId, Theme } from '../domain/types';

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)');

/** Donne à la barre d'état de l'iPhone la couleur de fond de la page. */
function syncStatusBar(): void {
  // On lit la variable, pas la couleur affichée : celle-ci peut être en pleine transition.
  const color = getComputedStyle(document.body).getPropertyValue('--page').trim();
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

function applyTheme(theme: Theme): void {
  const dark = theme === 'sombre' || (theme === 'auto' && prefersDark.matches);
  document.documentElement.dataset.theme = dark ? 'sombre' : 'clair';
  syncStatusBar();
}

export function useTheme(theme: Theme): void {
  useEffect(() => {
    applyTheme(theme);
    try {
      // Copie lue par public/theme.js au prochain lancement, avant l'ouverture de la base.
      localStorage.setItem('theme', theme);
    } catch {
      // Sans cette copie, l'appli suit simplement le réglage de l'iPhone au lancement.
    }
    const follow = () => applyTheme(theme);
    prefersDark.addEventListener('change', follow);
    return () => prefersDark.removeEventListener('change', follow);
  }, [theme]);
}

/** Pendant une séance, tout l'écran prend la teinte de la matière. */
export function useSubjectBackground(subjectId: SubjectId | null): void {
  useEffect(() => {
    if (!subjectId) return;
    document.body.dataset.subject = subjectId;
    syncStatusBar();
    return () => {
      delete document.body.dataset.subject;
      syncStatusBar();
    };
  }, [subjectId]);
}
