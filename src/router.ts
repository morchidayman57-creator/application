/*
 * Une navigation minimale, basée sur la partie « #/… » de l'adresse.
 * Elle fonctionne hors ligne et dans un sous-dossier de GitHub Pages, sans configuration.
 */
import { useLayoutEffect, useSyncExternalStore } from 'react';

export interface Place {
  /** « /chapitres/abc » → ['chapitres', 'abc'] */
  segments: string[];
  query: URLSearchParams;
  path: string;
  /** Position dans l'historique : 0 pour le premier écran ouvert. */
  depth: number;
  /** L'écran d'où l'on vient, s'il y en a un. */
  from: string | null;
}

interface HistoryState {
  depth: number;
  from: string | null;
}

function read(): Place {
  const [path = '', query = ''] = location.hash.replace(/^#/, '').split('?');
  const state = history.state as Partial<HistoryState> | null;
  return {
    segments: path.split('/').filter(Boolean).map(decodeURIComponent),
    query: new URLSearchParams(query),
    path: path || '/',
    depth: state?.depth ?? 0,
    from: state?.from ?? null,
  };
}

let place = read();
const listeners = new Set<() => void>();

/** Où en était la page quand on l'a quittée, pour y revenir au même endroit. */
const scrolls = new Map<number, number>();

function update() {
  place = read();
  for (const listener of listeners) listener();
}

history.scrollRestoration = 'manual';
window.addEventListener('popstate', update);

export function navigate(path: string, options: { replace?: boolean } = {}): void {
  const { depth, from, path: current } = place;
  if (options.replace) {
    scrolls.delete(depth);
    history.replaceState({ depth, from } satisfies HistoryState, '', `#${path}`);
  } else {
    scrolls.set(depth, window.scrollY);
    scrolls.delete(depth + 1);
    const state: HistoryState = { depth: depth + 1, from: current };
    history.pushState(state, '', `#${path}`);
  }
  update();
}

/** Quitte un écran terminé pour `path`, sans laisser deux fois `path` dans l'historique. */
export function leaveTo(path: string): void {
  if (place.depth > 0 && place.from === path) history.back();
  else navigate(path, { replace: true });
}

/** Revient à l'écran précédent, ou à `fallback` si l'appli vient de s'ouvrir ici. */
export function goBack(fallback: string): void {
  if (place.depth > 0) history.back();
  else navigate(fallback, { replace: true });
}

export function usePlace(): Place {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => place,
  );
}

export function useScrollMemory({ path, depth }: Place): void {
  useLayoutEffect(() => {
    window.scrollTo(0, scrolls.get(depth) ?? 0);
    // Un geste « retour » d'iOS ne passe pas par navigate() : on note la position en continu.
    const remember = () => scrolls.set(depth, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [path, depth]);
}
