import { useStore } from '../data/store';
import { subjectInfo } from '../domain/subjects';
import type { Settings, SubjectId } from '../domain/types';
import { useSpeech } from '../platform/speech';
import { Icon } from './Icon';

/** La voix choisie dans les réglages pour une langue, ou null pour les autres matières. */
export function voiceFor(subjectId: SubjectId, settings: Settings): string | null {
  const { lang } = subjectInfo(subjectId);
  if (lang === 'es') return settings.spanishVoice;
  if (lang === 'en') return settings.englishVoice;
  return null;
}

export function Speak({ text, subjectId }: { text: string; subjectId: SubjectId }) {
  const { settings } = useStore();
  const { state, speak } = useSpeech();
  const voice = voiceFor(subjectId, settings);
  if (!voice) return null;
  return (
    <div className="speak">
      <button
        type="button"
        className={state === 'parle' ? 'is-speaking' : ''}
        onClick={() => speak(text, voice)}
      >
        <Icon name="son" />
        <span>Écouter</span>
      </button>
      {state === 'impossible' && (
        <p role="status">
          Pas de son ? Vérifie le volume, puis le mode silencieux de l’iPhone.
        </p>
      )}
    </div>
  );
}
