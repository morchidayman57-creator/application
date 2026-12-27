import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  formatLong,
  formatWithYear,
  intervalLabel,
  isDayKey,
  relativeDay,
  toDayKey,
} from '../src/domain/dates';

describe('dates', () => {
  it('utilise la date locale, même tard le soir', () => {
    expect(toDayKey(new Date(2026, 11, 27, 23, 59))).toBe('2026-12-27');
    expect(toDayKey(new Date(2026, 11, 28, 0, 1))).toBe('2026-12-28');
  });

  it('ajoute des jours en passant les mois, les années et le 29 février', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it("ne se trompe pas au changement d'heure", () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-10-30', '2027-11-01')).toBe(2);
  });

  it('reconnaît les vraies dates', () => {
    expect(isDayKey('2027-02-28')).toBe(true);
    expect(isDayKey('2027-02-30')).toBe(false);
    expect(isDayKey('27/12/2026')).toBe(false);
    expect(isDayKey(null)).toBe(false);
  });

  it('écrit les dates en bon français', () => {
    expect(formatLong('2026-12-27')).toBe('dimanche 27 décembre');
    expect(formatLong('2027-01-01')).toBe('vendredi 1er janvier');
    expect(formatLong('2027-01-11')).toBe('lundi 11 janvier');
    expect(formatWithYear('2027-01-01')).toBe('1er janvier 2027');
  });

  it('décrit un jour par rapport à aujourd’hui', () => {
    expect(relativeDay('2026-12-27', '2026-12-27')).toBe('aujourd’hui');
    expect(relativeDay('2026-12-28', '2026-12-27')).toBe('demain');
    expect(relativeDay('2027-01-02', '2026-12-27')).toBe('dans 6 jours');
    expect(relativeDay('2026-12-24', '2026-12-27')).toBe('il y a 3 jours');
  });

  it('donne un libellé court pour les boutons', () => {
    expect([1, 6, 15, 38, 95, 365].map(intervalLabel)).toEqual([
      'demain',
      '6 jours',
      '15 jours',
      '1 mois',
      '3 mois',
      '1 an',
    ]);
  });
});
