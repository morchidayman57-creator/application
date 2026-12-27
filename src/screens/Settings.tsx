import { useRef, useState, type ReactNode } from 'react';
import { Button, Link } from '../components/Button';
import { Segmented } from '../components/forms';
import { Icon, type IconName } from '../components/Icon';
import { Rich } from '../components/Rich';
import { Screen, Section } from '../components/Screen';
import { Sheet } from '../components/Sheet';
import { Speak } from '../components/Speak';
import { toast } from '../components/Toast';
import { db } from '../data/db';
import { replaceAll, updateSettings } from '../data/repo';
import { useStore } from '../data/store';
import { readBackup, type AppData, type Backup } from '../domain/backup';
import { formatWithYear, relativeDay, toDayKey } from '../domain/dates';
import { BACKUP_EVERY_DAYS, NEW_PER_DAY_CHOICES } from '../domain/settings';
import type { EnglishVoice, Settings, SpanishVoice, Theme } from '../domain/types';
import { plural } from '../domain/words';
import { isAppleMobile } from '../platform/device';
import { useBackup } from './useBackup';

const THEMES: { value: Theme; label: string }[] = [
  { value: 'auto', label: 'Automatique' },
  { value: 'clair', label: 'Clair' },
  { value: 'sombre', label: 'Sombre' },
];

const SPANISH: { value: SpanishVoice; label: string }[] = [
  { value: 'es-ES', label: 'Espagne' },
  { value: 'es-MX', label: 'Mexique' },
];

const ENGLISH: { value: EnglishVoice; label: string }[] = [
  { value: 'en-GB', label: 'Royaume-Uni' },
  { value: 'en-US', label: 'États-Unis' },
];

const dayOf = (time: number) => toDayKey(new Date(time));

export function SettingsScreen() {
  const { settings, today } = useStore();
  const set = (patch: Partial<Settings>) => void updateSettings(db, patch);
  return (
    <Screen title="Réglages">
      <ul className="list">
        <li>
          <Row
            to="/reglages/sauvegarde"
            icon="partager"
            title="Sauvegarde"
            text={
              settings.lastBackupAt
                ? `Dernière : ${relativeDay(dayOf(settings.lastBackupAt), today)}`
                : 'Pas encore faite'
            }
          />
        </li>
        <li>
          <Row to="/reglages/aide" icon="aide" title="Aide" text="Comment marche l’appli" />
        </li>
      </ul>

      <Segmented
        legend="Affichage"
        hint="Automatique suit le réglage de ton iPhone."
        options={THEMES}
        value={settings.theme}
        onChange={(theme) => set({ theme })}
      />

      <Segmented
        legend="Nouvelles cartes par jour"
        hint="Elles s’ajoutent aux cartes à revoir. Commence avec 10, puis ajuste."
        options={NEW_PER_DAY_CHOICES.map((value) => ({ value, label: String(value) }))}
        value={settings.newPerDay}
        onChange={(newPerDay) => set({ newPerDay })}
      />

      <Section title="Prononciation">
        <div className="panel voices">
          <Segmented
            legend="Espagnol"
            options={SPANISH}
            value={settings.spanishVoice}
            onChange={(spanishVoice) => set({ spanishVoice })}
          />
          <Speak text="¡Hola! ¿Qué tal estás?" subjectId="espagnol" />
        </div>
        <div className="panel voices">
          <Segmented
            legend="Anglais"
            options={ENGLISH}
            value={settings.englishVoice}
            onChange={(englishVoice) => set({ englishVoice })}
          />
          <Speak text="Hello! How are you today?" subjectId="anglais" />
        </div>
      </Section>

      <p className="version">Mes révisions, version {__APP_VERSION__}</p>
    </Screen>
  );
}

function Row({
  to,
  icon,
  title,
  text,
}: {
  to: string;
  icon: IconName;
  title: string;
  text: string;
}) {
  return (
    <Link to={to} className="row">
      <Icon name={icon} />
      <span className="row-text">
        <strong>{title}</strong>
        <small>{text}</small>
      </span>
      <Icon name="suivant" size={20} />
    </Link>
  );
}

const describe = (data: Pick<AppData, 'cards' | 'chapters'>) =>
  `${plural(data.cards.length, 'fiche')} dans ${plural(data.chapters.length, 'chapitre')}`;

export function BackupScreen() {
  const store = useStore();
  const { settings, today, cards } = store;
  const { save, download, refused } = useBackup();
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<Backup | null>(null);
  const [error, setError] = useState('');

  const open = async (file: File | undefined) => {
    setError('');
    if (!file) return;
    const reading = readBackup(await file.text().catch(() => ''));
    if (reading.ok) setFound(reading.backup);
    else setError(reading.message);
  };

  const restore = async (backup: Backup) => {
    setFound(null);
    try {
      await replaceAll(db, backup.data);
      toast('Données restaurées');
    } catch {
      setError('La restauration a échoué. Tes données actuelles n’ont pas changé.');
    }
  };

  return (
    <Screen title="Sauvegarde" back="/reglages" backLabel="Réglages">
      <p className="lead">
        Tes fiches et tes résultats sont seulement sur cet iPhone. Si tu supprimes l’appli, ils
        disparaissent avec elle. Une sauvegarde est un fichier qui permet de tout retrouver.
      </p>

      <Section title="Sauvegarder">
        <p className="section-text">
          {settings.lastBackupAt
            ? `Dernière sauvegarde le ${formatWithYear(dayOf(settings.lastBackupAt))}, ${relativeDay(dayOf(settings.lastBackupAt), today)}.`
            : 'Tu n’as pas encore fait de sauvegarde.'}{' '}
          L’appli te le rappelle tous les {BACKUP_EVERY_DAYS} jours.
        </p>
        <Button icon="partager" disabled={cards.length === 0} onClick={() => void save()}>
          Sauvegarder maintenant
        </Button>
        {isAppleMobile && !refused && (
          <p className="field-hint">
            Dans la fenêtre qui s’ouvre, choisis « Enregistrer dans Fichiers », puis un dossier, par
            exemple dans iCloud Drive.
          </p>
        )}
        {refused && (
          <div className="notice notice-warn">
            <p>La fenêtre de partage ne s’est pas ouverte. Tu peux télécharger le fichier.</p>
            <Button look="secondaire" icon="importer" onClick={() => void download()}>
              Télécharger le fichier
            </Button>
          </div>
        )}
      </Section>

      <Section title="Restaurer">
        <p className="section-text">
          Choisis un fichier « mes-revisions » dans l’app Fichiers. L’appli te montrera son contenu
          avant de remplacer quoi que ce soit.
        </p>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Fichier de sauvegarde"
          onChange={(event) => {
            const file = event.target.files?.[0];
            void open(file);
            // Permet de choisir de nouveau le même fichier.
            event.target.value = '';
          }}
        />
        {error && (
          <p className="notice notice-bad" role="alert">
            {error}
          </p>
        )}
        <Button look="secondaire" icon="importer" onClick={() => input.current?.click()}>
          Choisir une sauvegarde
        </Button>
      </Section>

      {found && (
        <Sheet title="Restaurer cette sauvegarde ?" onClose={() => setFound(null)}>
          <dl className="compare">
            <div>
              <dt>Dans le fichier, du {formatWithYear(dayOf(found.exportedAt))}</dt>
              <dd>{describe(found.data)}</dd>
            </div>
            <div>
              <dt>Dans l’appli, maintenant</dt>
              <dd>{cards.length > 0 ? describe(store) : 'Aucune fiche'}</dd>
            </div>
          </dl>
          {cards.length > 0 && (
            <p className="sheet-text">
              Le contenu du fichier remplacera toutes tes fiches et tous tes résultats actuels.
            </p>
          )}
          <div className="stack">
            <Button look={cards.length > 0 ? 'danger' : 'principal'} onClick={() => void restore(found)}>
              {cards.length > 0 ? 'Remplacer mes données' : 'Restaurer'}
            </Button>
            <Button look="secondaire" onClick={() => setFound(null)}>
              Annuler
            </Button>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}

export function HelpScreen() {
  return (
    <Screen title="Aide" back="/reglages" backLabel="Réglages">
      <div className="help">
        <Question title="Comment créer des fiches à partir de mon cours ?">
          <ol className="numbered">
            <li>
              Dans l’onglet Matières, touche « Créer des fiches avec Claude ». Choisis la matière et le
              chapitre, puis colle ton cours.
            </li>
            <li>Touche « Copier la demande pour Claude » et colle-la dans Claude.</li>
            <li>Copie la réponse de Claude, reviens dans l’appli et colle-la.</li>
            <li>Vérifie les fiches, corrige-les si besoin, puis enregistre-les.</li>
          </ol>
          <p>Claude peut se tromper : compare toujours les fiches avec ton cours.</p>
        </Question>
        <Question title="Que veulent dire les quatre boutons ?">
          <dl>
            <dt>À revoir</dt>
            <dd>Tu ne savais pas. La carte revient tout de suite, puis demain.</dd>
            <dt>Difficile</dt>
            <dd>Tu as trouvé, mais avec beaucoup d’hésitation.</dd>
            <dt>Bien</dt>
            <dd>Tu as trouvé en réfléchissant un peu. C’est la réponse la plus courante.</dd>
            <dt>Facile</dt>
            <dd>Tu savais tout de suite.</dd>
          </dl>
          <p>
            Sous chaque bouton, l’appli indique quand la carte reviendra. Une carte est « acquise »
            quand elle ne revient plus avant 6 jours ou plus.
          </p>
          <p>
            Quand tu t’entraînes en avance, une carte que tu sais garde sa date prévue : « Difficile »,
            « Bien » et « Facile » affichent alors le même délai.
          </p>
        </Question>
        <Question title="Comment écrire une formule ?">
          <p>
            Dans un champ « Formule », écris-la simplement : U = R × I, ou b² - 4ac. Dans une phrase,
            place-la entre deux signes $ : $x^2$ devient <Rich text="$x^2$" latex />.
          </p>
          <p>
            Les boutons sous le champ écrivent les fractions, les racines et les puissances à ta place.
            L’aperçu, plus bas, montre le résultat.
          </p>
        </Question>
        <Question title="À quoi sert « Contrôle bientôt » ?">
          <p>
            Choisis la date de ton contrôle dans une matière, puis les chapitres au programme. L’appli
            répartit leurs cartes sur les jours qui restent, pour que tu les aies toutes revues avant
            la date. Après le contrôle, elles reprennent leur rythme normal.
          </p>
        </Question>
        <Question title="Si j’oublie un accent en espagnol ?">
          <p>
            La réponse compte comme juste. L’appli te montre quand même l’accent oublié, pour que tu
            le retiennes. En espagnol, l’accent peut changer le sens du mot.
          </p>
        </Question>
        <Question title="Je n’entends pas la prononciation">
          <p>
            Monte le volume pendant que tu touches « Écouter », et vérifie que l’iPhone n’est pas en
            mode silencieux. Tu peux changer d’accent dans les réglages.
          </p>
        </Question>
        <Question title="Où sont mes cours et mes résultats ?">
          <p>
            Uniquement sur ton iPhone, dans l’appli. Rien n’est envoyé sur Internet, sauf ce que tu
            colles toi-même dans Claude. Pense à faire une sauvegarde chaque semaine : supprimer
            l’appli efface tout.
          </p>
        </Question>
        <Question title="Faut-il une connexion ?">
          <p>
            Non, sauf pour ouvrir Claude et pour recevoir une nouvelle version de l’appli. Tout le
            reste fonctionne sans Internet.
          </p>
        </Question>
      </div>
    </Screen>
  );
}

function Question({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details>
      <summary>
        <span>{title}</span>
        <Icon name="suivant" size={20} />
      </summary>
      <div className="help-text">{children}</div>
    </details>
  );
}
