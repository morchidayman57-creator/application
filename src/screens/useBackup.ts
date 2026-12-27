import { useState } from 'react';
import { toast } from '../components/Toast';
import { db } from '../data/db';
import { updateSettings } from '../data/repo';
import { useStore, type Store } from '../data/store';
import { backupFileName, createBackup, type AppData } from '../domain/backup';
import { downloadFile, exportFile } from '../platform/files';

/** Les données à sauvegarder. Elles sont déjà en mémoire : iOS exige une réponse immédiate. */
function dataOf(store: Store): AppData {
  const { subjects, chapters, courses, cards, items, journal, days, quizzes, settings } = store;
  return {
    subjects,
    chapters,
    courses,
    cards,
    items,
    journal: journal.map(({ id: _id, ...entry }) => entry),
    days,
    quizzes,
    settings,
  };
}

export function useBackup() {
  const store = useStore();
  /** iOS a refusé la feuille de partage : on propose un téléchargement classique. */
  const [refused, setRefused] = useState(false);

  const prepare = () => {
    const now = Date.now();
    return { now, name: backupFileName(now), text: JSON.stringify(createBackup(dataOf(store), now)) };
  };
  const done = async (now: number) => {
    await updateSettings(db, { lastBackupAt: now, backupSnoozedOn: null });
    toast('Sauvegarde faite');
  };

  return {
    refused,
    save: async (): Promise<boolean> => {
      const { now, name, text } = prepare();
      const result = await exportFile(name, text);
      if (result === 'fait') await done(now);
      setRefused(result === 'refuse');
      return result === 'fait';
    },
    download: async (): Promise<void> => {
      const { now, name, text } = prepare();
      downloadFile(name, text);
      setRefused(false);
      await done(now);
    },
  };
}
