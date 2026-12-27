import { daysBetween, toDayKey } from './dates';
import type { DayKey, Settings } from './types';

export const NEW_PER_DAY_CHOICES = [5, 10, 15, 20, 30] as const;

export function defaultSettings(now: number): Settings {
  return {
    theme: 'auto',
    newPerDay: 10,
    spanishVoice: 'es-ES',
    englishVoice: 'en-GB',
    firstUseAt: now,
    lastBackupAt: null,
    backupSnoozedOn: null,
  };
}

export const BACKUP_EVERY_DAYS = 7;

/** Faut-il rappeler la sauvegarde à l'ouverture ? Une fois par semaine, dès qu'il y a des fiches. */
export function isBackupDue(settings: Settings, hasCards: boolean, today: DayKey): boolean {
  if (!hasCards || settings.backupSnoozedOn === today) return false;
  const last = toDayKey(new Date(settings.lastBackupAt ?? settings.firstUseAt));
  return daysBetween(last, today) >= BACKUP_EVERY_DAYS;
}
