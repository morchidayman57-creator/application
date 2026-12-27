import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { isAppleMobile, isInstalled } from '../platform/device';
import { Button } from './Button';
import { toast } from './Toast';

const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Prévient quand une nouvelle version est prête. Rien ne change sans l'accord de l'utilisatrice,
 * et le message attend la fin d'une séance ou d'une saisie (`visible`).
 */
export function UpdateBanner({ visible }: { visible: boolean }) {
  const [updating, setUpdating] = useState(false);
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onOfflineReady() {
      // Dans Safari, l'appli n'est pas encore installée : ce message serait trompeur.
      if (isInstalled() || !isAppleMobile) toast('L’appli fonctionne maintenant sans connexion');
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // Une appli installée peut rester ouverte des jours : on vérifie aussi à son retour.
      let checkedAt = Date.now();
      document.addEventListener('visibilitychange', () => {
        const isStale = Date.now() - checkedAt > CHECK_EVERY_MS;
        if (document.visibilityState !== 'visible' || !navigator.onLine || !isStale) return;
        checkedAt = Date.now();
        void registration.update().catch(() => undefined);
      });
    },
  });
  if (!ready || !visible) return null;
  return (
    <aside className="update" role="status">
      <p>Une nouvelle version est prête.</p>
      <Button
        look="secondaire"
        disabled={updating}
        onClick={() => {
          setUpdating(true);
          void updateServiceWorker(true);
        }}
      >
        Mettre à jour
      </Button>
    </aside>
  );
}
