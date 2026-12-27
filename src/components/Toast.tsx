import { useEffect, useSyncExternalStore } from 'react';
import { Icon, type IconName } from './Icon';

interface Message {
  id: number;
  text: string;
  icon: IconName;
}

let current: Message | null = null;
const listeners = new Set<() => void>();

function set(message: Message | null) {
  current = message;
  for (const listener of listeners) listener();
}

/** Confirme une action par un court message en haut de l'écran, loin des boutons. */
export function toast(text: string, icon: IconName = 'coche'): void {
  set({ id: (current?.id ?? 0) + 1, text, icon });
}

/** Signale que quelque chose n'a pas marché. */
export const toastProblem = (text: string) => toast(text, 'alerte');

export function Toasts() {
  const message = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => set(null), 3200);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div className="toasts" role="status">
      {message && (
        <p key={message.id} className="toast">
          <Icon name={message.icon} size={20} />
          {message.text}
        </p>
      )}
    </div>
  );
}
