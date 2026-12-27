import type { DayKey } from './types';

/*
 * Les dates sont manipulées comme des numéros de jour, sans heure.
 * On évite ainsi les surprises du passage à l'heure d'été.
 */
const MS_PER_DAY = 86_400_000;

const pad = (n: number, size = 2) => String(n).padStart(size, '0');

export function toDayKey(date: Date): DayKey {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dayNumber(key: DayKey): number {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number);
  return Math.round(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

export function fromDayNumber(n: number): DayKey {
  return new Date(n * MS_PER_DAY).toISOString().slice(0, 10);
}

export function addDays(key: DayKey, days: number): DayKey {
  return fromDayNumber(dayNumber(key) + days);
}

/** Nombre de jours de `from` à `to` (négatif si `to` est passé). */
export function daysBetween(from: DayKey, to: DayKey): number {
  return dayNumber(to) - dayNumber(from);
}

export function isDayKey(value: unknown): value is DayKey {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(dayNumber(value)) &&
    fromDayNumber(dayNumber(value)) === value
  );
}

const LONG = new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

const WITH_YEAR = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const asDate = (key: DayKey) => new Date(dayNumber(key) * MS_PER_DAY);

/** En français on écrit « 1er janvier », pas « 1 janvier ». */
const firstOfMonth = (text: string) =>
  text.replace(/(^|\s)1(?=\s)/, (_match, before: string) => `${before}1er`);

/** « jeudi 7 janvier » */
export function formatLong(key: DayKey): string {
  return firstOfMonth(LONG.format(asDate(key)));
}

/** « 7 janvier 2027 » */
export function formatWithYear(key: DayKey): string {
  return firstOfMonth(WITH_YEAR.format(asDate(key)));
}

/** « aujourd’hui », « demain », « dans 5 jours », « il y a 3 jours » */
export function relativeDay(key: DayKey, today: DayKey): string {
  const diff = daysBetween(today, key);
  if (diff === 0) return 'aujourd’hui';
  if (diff === 1) return 'demain';
  if (diff === -1) return 'hier';
  return diff > 0 ? `dans ${diff} jours` : `il y a ${-diff} jours`;
}

/** Libellé court sous les boutons de réponse : « demain », « 6 jours », « 2 mois ». */
export function intervalLabel(days: number): string {
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days < 30) return `${days} jours`;
  if (days < 350) return `${Math.round(days / 30)} mois`;
  return '1 an';
}

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('fr-FR') + text.slice(1);
}
