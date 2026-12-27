import { useSyncExternalStore } from 'react';

/** iPhone ou iPad (un iPad récent se présente comme un Mac avec écran tactile). */
export const isAppleMobile =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

const standalone = window.matchMedia('(display-mode: standalone)');

export function isInstalled(): boolean {
  return standalone.matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Vrai quand l'appli a été ouverte depuis son icône sur l'écran d'accueil. */
export function useIsInstalled(): boolean {
  return useSyncExternalStore(
    (listener) => {
      standalone.addEventListener('change', listener);
      return () => standalone.removeEventListener('change', listener);
    },
    isInstalled,
  );
}

/** Demande à iOS de ne pas effacer les données de l'appli pour gagner de la place. */
export function protectStorage(): void {
  void navigator.storage?.persist?.().catch(() => false);
}
