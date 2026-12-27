/*
 * La prononciation, avec les voix déjà présentes sur l'iPhone.
 * On indique seulement la langue : iOS choisit lui-même la meilleure voix installée.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechState = 'silence' | 'parle' | 'impossible';

export function useSpeech() {
  const [state, setState] = useState<SpeechState>('silence');
  // Safari oublie parfois une phrase en cours si plus rien n'y fait référence.
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  const stop = useCallback(() => {
    current.current = null;
    if ('speechSynthesis' in window && speechSynthesis.speaking) speechSynthesis.cancel();
  }, []);

  useEffect(() => stop, [stop]);

  const speak = useCallback(
    (text: string, lang: string) => {
      if (!('speechSynthesis' in window)) {
        setState('impossible');
        return;
      }
      stop();
      const utterance = new SpeechSynthesisUtterance(text.replace(/[()]/g, ''));
      utterance.lang = lang;
      utterance.rate = 0.9;
      const finish = (next: SpeechState) => () => {
        if (current.current !== utterance) return;
        current.current = null;
        setState(next);
      };
      utterance.onend = finish('silence');
      utterance.onerror = finish('impossible');
      current.current = utterance;
      setState('parle');
      speechSynthesis.speak(utterance);
    },
    [stop],
  );

  return { state, speak, stop };
}
