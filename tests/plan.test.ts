import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from '../src/domain/dates';
import {
  atStartOfDay,
  forecastExam,
  keepSiblingsApart,
  lastRoundStart,
  planDay,
  programOfToday,
  upcomingExams,
  type Exam,
} from '../src/domain/plan';
import { review } from '../src/domain/sm2';
import type { Chapter, Item, JournalEntry, SubjectState } from '../src/domain/types';
import { freshItems, item, seen } from './outils';

const TODAY = '2027-01-04';

const exam = (days: number, patch: Partial<Exam> = {}): Exam => ({
  subjectId: 'maths',
  date: addDays(TODAY, days),
  since: TODAY,
  chapterIds: ['ch1'],
  ...patch,
});

/** Joue tous les jours jusqu'à la veille du contrôle ; `skip` liste les jours manqués. */
function simulate(start: Item[], target: Exam, skip: number[] = []) {
  const states = new Map(start.map((i) => [i.id, i]));
  const counts: number[] = [];
  const seenOn = new Map<string, string[]>();
  for (let d = 0; addDays(TODAY, d) < target.date; d++) {
    const today = addDays(TODAY, d);
    const plan = planDay({ items: [...states.values()], exams: [target], newPerDay: 10, today });
    counts.push(plan.length);
    if (skip.includes(d)) continue;
    for (const entry of plan) {
      states.set(entry.id, { ...entry, ...review(entry, 'good', today) });
      seenOn.set(entry.id, [...(seenOn.get(entry.id) ?? []), today]);
    }
  }
  return { counts, seenOn, states };
}

describe('programme du jour', () => {
  it('réunit les cartes dont la date est arrivée et quelques nouvelles', () => {
    const items = [
      item('retard', seen({ due: addDays(TODAY, -3) })),
      item('jour', seen({ due: TODAY })),
      item('demain', seen({ due: addDays(TODAY, 1) })),
      ...freshItems(30),
    ];
    const plan = planDay({ items, exams: [], newPerDay: 10, today: TODAY });
    expect(plan).toHaveLength(12);
    expect(plan.map((i) => i.cardId)).toEqual(expect.arrayContaining(['retard', 'jour']));
    expect(plan.map((i) => i.cardId)).not.toContain('demain');
  });

  it('alterne les matières parmi les nouvelles cartes', () => {
    const items = [
      ...freshItems(20, { subjectId: 'maths' }, 'm'),
      ...freshItems(20, { subjectId: 'anglais', chapterId: 'ch2' }, 'a'),
    ];
    const plan = planDay({ items, exams: [], newPerDay: 10, today: TODAY });
    expect(plan.filter((i) => i.subjectId === 'anglais')).toHaveLength(5);
  });

  it('ne présente le mot à écrire qu’après avoir vu sa traduction un autre jour', () => {
    const items = freshItems(3, { type: 'vocabulaire', subjectId: 'espagnol' });
    const first = planDay({ items, exams: [], newPerDay: 10, today: TODAY });
    expect(first.map((i) => i.direction)).toEqual(['recto', 'recto', 'recto']);

    const after = items.map((i) =>
      i.direction === 'recto' ? { ...i, ...review(i, 'good', TODAY) } : i,
    );
    const second = planDay({ items: after, exams: [], newPerDay: 10, today: addDays(TODAY, 1) });
    expect(second.filter((i) => i.direction === 'verso')).toHaveLength(3);
  });

  it('reste identique toute la journée, même quand on avance', () => {
    const items = freshItems(25);
    const input = { exams: [exam(6)], newPerDay: 10, today: TODAY };
    const start = programOfToday({ ...input, items, journal: [] });

    const journal: JournalEntry[] = [];
    let current = items;
    start.plan.slice(0, 4).forEach((done, index) => {
      journal.push({ date: TODAY, itemId: done.id, grade: 'good', before: done, at: index });
      current = current.map((i) => (i.id === done.id ? { ...i, ...review(i, 'good', TODAY) } : i));
    });
    const later = programOfToday({ ...input, items: current, journal });
    expect(later.plan.map((i) => i.id)).toEqual(start.plan.map((i) => i.id));
    expect(later.done).toBe(4);
    expect(later.remaining.map((i) => i.id)).toEqual(start.plan.slice(4).map((i) => i.id));
  });

  it('retrouve l’état du matin à partir de la première réponse du jour', () => {
    const morning = item('x', seen({ due: TODAY }));
    const once = { ...morning, ...review(morning, 'again', TODAY) };
    const journal: JournalEntry[] = [
      { date: TODAY, itemId: morning.id, grade: 'good', before: once, at: 2 },
      { date: TODAY, itemId: morning.id, grade: 'again', before: morning, at: 1 },
      { date: addDays(TODAY, -1), itemId: morning.id, grade: 'good', before: once, at: 0 },
    ];
    expect(atStartOfDay([once], journal, TODAY)[0]!.due).toBe(TODAY);
  });

  it('sépare les deux sens d’un même mot', () => {
    const ordered = keepSiblingsApart(
      ['a', 'a', 'b', 'c', 'd', 'e', 'f', 'g'].map((cardId) => ({ cardId })),
    );
    expect(ordered.map((i) => i.cardId)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'a', 'g']);
  });
});

describe('contrôle bientôt', () => {
  it('ne garde que les contrôles à venir, du plus proche au plus lointain', () => {
    const subjects: SubjectState[] = [
      { id: 'maths', examDate: addDays(TODAY, 9), examSince: TODAY },
      { id: 'anglais', examDate: addDays(TODAY, 2), examSince: TODAY },
      { id: 'espagnol', examDate: addDays(TODAY, -1), examSince: null },
      { id: 'physique-chimie', examDate: null, examSince: null },
    ];
    const chapters: Chapter[] = [
      { id: 'a', subjectId: 'maths', name: 'A', examMode: true, createdAt: 0 },
      { id: 'b', subjectId: 'maths', name: 'B', examMode: false, createdAt: 0 },
    ];
    const exams = upcomingExams(subjects, chapters, TODAY);
    expect(exams.map((e) => e.subjectId)).toEqual(['anglais', 'maths']);
    expect(exams[1]!.chapterIds).toEqual(['a']);
  });

  it('réserve un tiers du temps au dernier tour, ou plus s’il n’y a rien de nouveau', () => {
    const length = (somethingNew: boolean) => (days: number) => {
      const e = exam(days);
      return daysBetween(lastRoundStart(e, somethingNew), e.date);
    };
    expect([1, 2, 3, 6, 9, 14, 30].map(length(true))).toEqual([1, 1, 1, 2, 3, 4, 5]);
    expect([1, 2, 3, 6, 9, 14, 30].map(length(false))).toEqual([1, 2, 3, 5, 5, 5, 5]);
  });

  it('répartit les cartes au lieu de tout garder pour la veille', () => {
    const { counts } = simulate(freshItems(30), exam(10));
    // 7 jours de découverte : 5 nouvelles par jour, plus les révisions de la veille.
    expect(counts[0]).toBe(5);
    expect(Math.max(...counts)).toBeLessThanOrEqual(15);
  });

  it('étale aussi un petit chapitre, sans journée vide ni journée chargée', () => {
    expect(simulate(freshItems(11), exam(9)).counts).toEqual([2, 4, 4, 4, 4, 3, 3, 2, 2]);
    expect(simulate(freshItems(20), exam(14)).counts).toEqual([
      2, 4, 4, 4, 4, 4, 4, 6, 6, 6, 6, 4, 3, 3,
    ]);
  });

  it('montre chaque carte avant le contrôle, et la revoit pendant le dernier tour', () => {
    for (const days of [1, 2, 3, 4, 5, 7, 10, 14, 21, 40]) {
      const target = exam(days);
      const { seenOn } = simulate(freshItems(37), target);
      expect(seenOn.size, `${days} jours`).toBe(37);
      const start = lastRoundStart(target, false);
      for (const [id, dates] of seenOn) {
        expect(dates.at(-1)! >= start, `${id} à ${days} jours`).toBe(true);
        expect(dates.at(-1)! < target.date).toBe(true);
      }
    }
  });

  it('fait voir chaque carte au moins deux fois dès qu’il reste deux jours', () => {
    for (const days of [2, 3, 6, 12]) {
      const { seenOn } = simulate(freshItems(24), exam(days));
      for (const dates of seenOn.values()) expect(dates.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('avance les cartes déjà connues qui ne reviendraient qu’après le contrôle', () => {
    const known = Array.from({ length: 12 }, (_, i) =>
      item(`k${i}`, seen({ due: addDays(TODAY, 60), interval: 90 })),
    );
    const { counts, seenOn, states } = simulate(known, exam(9));
    expect(seenOn.size).toBe(12);
    expect(counts).toEqual([0, 0, 0, 0, 3, 3, 2, 2, 2]);
    // Le rythme normal reprend ensuite : la date prévue n'a pas bougé.
    for (const state of states.values()) expect(state.due).toBe(addDays(TODAY, 60));
  });

  it('étale aussi un chapitre déjà connu quand le contrôle est tout proche', () => {
    const known = Array.from({ length: 30 }, (_, i) =>
      item(`k${i}`, seen({ due: addDays(TODAY, i % 12) })),
    );
    const { counts } = simulate(known, exam(3));
    expect(Math.max(...counts)).toBeLessThanOrEqual(12);
  });

  it('rattrape un jour manqué sur les jours suivants', () => {
    const missed = simulate(freshItems(30), exam(10), [1, 2]);
    expect(missed.seenOn.size).toBe(30);
    expect(Math.max(...missed.counts)).toBeLessThan(25);
  });

  it('un contrôle demain met tout le chapitre au programme aujourd’hui', () => {
    const items = freshItems(18);
    const plan = planDay({ items, exams: [exam(1)], newPerDay: 10, today: TODAY });
    expect(plan).toHaveLength(18);
  });

  it('ne touche pas aux chapitres qui ne sont pas au programme', () => {
    const others = freshItems(20, { chapterId: 'ch2' }, 'autre');
    const plan = planDay({
      items: [...freshItems(4), ...others],
      exams: [exam(1)],
      newPerDay: 10,
      today: TODAY,
    });
    expect(plan.filter((i) => i.chapterId === 'ch1')).toHaveLength(4);
    expect(plan.filter((i) => i.chapterId === 'ch2')).toHaveLength(6);
  });

  it('n’ajoute plus rien le jour du contrôle', () => {
    const items = [item('k', seen({ due: addDays(TODAY, 30) }))];
    expect(planDay({ items, exams: [exam(0)], newPerDay: 10, today: TODAY })).toEqual([]);
  });

  it('prévoit la charge de chaque jour jusqu’à la veille', () => {
    const items = freshItems(30);
    const target = exam(10);
    const forecast = forecastExam(items, target, TODAY);
    expect(forecast).toHaveLength(10);
    expect(forecast.map((d) => d.count)).toEqual(simulate(items, target).counts);
    expect(forecast.at(-1)!.date).toBe(addDays(target.date, -1));
  });
});
