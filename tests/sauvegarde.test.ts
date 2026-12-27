import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RevisionDb } from '../src/data/db';
import {
  addCards,
  addChapter,
  addCourse,
  addQuiz,
  deleteCard,
  deleteChapter,
  getDraft,
  getSettings,
  prepare,
  readAll,
  recordReview,
  replaceAll,
  saveDeck,
  saveDraft,
  setExamDate,
  setExamMode,
  undoReview,
  updateCard,
  updateSettings,
} from '../src/data/repo';
import { backupFileName, createBackup, readBackup, type Backup } from '../src/domain/backup';
import { addDays } from '../src/domain/dates';
import { defaultSettings, isBackupDue } from '../src/domain/settings';
import { content } from './outils';

const NOW = new Date(2027, 0, 4, 18, 30).getTime();
const TODAY = '2027-01-04';

let db: RevisionDb;
let counter = 0;

beforeEach(async () => {
  db = new RevisionDb(`test-${counter++}`);
  await prepare(db, NOW);
});
afterEach(async () => {
  await db.delete();
});

/** Remplit la base avec un peu de tout, formules et accents compris. */
async function fill() {
  const maths = await addChapter(db, 'maths', 'Second degré');
  const spanish = await addChapter(db, 'espagnol', 'Las vacaciones');
  await addCourse(db, maths.id, 'Le discriminant…\n$\\Delta = b^2 - 4ac$', 'Leçon 1');
  const formulas = await addCards(db, maths, [
    content({ type: 'formule', question: 'Discriminant ?', answer: '$\\Delta = b^2 - 4ac$' }),
    content({ type: 'qcm', question: 'Q ?', answer: 'bonne', distractors: ['a', 'b'] }),
  ]);
  const words = await addCards(db, spanish, [
    content({ type: 'vocabulaire', question: 'mañana', answer: 'demain', accepted: ['el mañana'] }),
  ]);
  await setExamDate(db, 'espagnol', addDays(TODAY, 8), TODAY);
  await setExamMode(db, spanish.id, true);
  await recordReview(db, `${formulas[0]!.id}:recto`, 'good', TODAY, NOW);
  await recordReview(db, `${words[0]!.id}:recto`, 'again', TODAY, NOW + 1);
  await addQuiz(db, {
    at: NOW,
    date: TODAY,
    subjectId: 'maths',
    chapterIds: [maths.id],
    total: 1,
    correct: 1,
  });
  await updateSettings(db, { theme: 'sombre', newPerDay: 15 });
  return { maths, spanish, formulas, words };
}

const exportText = async (at = NOW) => JSON.stringify(createBackup(await readAll(db), at));

function readOk(text: string): Backup {
  const reading = readBackup(text);
  if (!reading.ok) throw new Error(reading.message);
  return reading.backup;
}

describe('base de données', () => {
  it('crée les quatre matières une seule fois', async () => {
    await prepare(db, NOW);
    expect((await db.subjects.toArray()).map((s) => s.id).sort()).toEqual([
      'anglais',
      'espagnol',
      'maths',
      'physique-chimie',
    ]);
  });

  it('crée deux révisions pour un mot de vocabulaire, une pour les autres fiches', async () => {
    await fill();
    expect(await db.cards.count()).toBe(3);
    expect(await db.items.count()).toBe(4);
  });

  it('enregistre d’un coup le chapitre, le cours et les fiches préparées par Claude', async () => {
    await saveDraft(db, { course: 'brouillon' });
    const deck = {
      subjectId: 'maths' as const,
      chapterId: null,
      newChapter: ' Second degré ',
      course: 'Le cours',
      courseTitle: 'Leçon 1',
      contents: [content({ question: 'A' }), content({ question: 'B' })],
    };
    const chapterId = await saveDeck(db, deck);
    expect(await db.chapters.get(chapterId)).toMatchObject({ name: 'Second degré', subjectId: 'maths' });
    expect((await db.courses.toArray()).map((c) => c.text)).toEqual(['Le cours']);
    expect(await getDraft(db)).toBeUndefined();

    // Une deuxième fois, dans le même chapitre, avec un cours déjà enregistré.
    const contents = [content({ question: 'C' })];
    expect(await saveDeck(db, { ...deck, chapterId, course: '', contents })).toBe(chapterId);
    expect(await db.chapters.count()).toBe(1);
    expect(await db.courses.count()).toBe(1);
    const cards = await db.cards.orderBy('chapterId').toArray();
    const inOrder = cards.sort((a, b) => a.createdAt - b.createdAt).map((c) => c.question);
    expect(inOrder).toEqual(['A', 'B', 'C']);
    expect(await db.items.count()).toBe(3);
  });

  it('enregistre une réponse puis l’annule sans laisser de trace', async () => {
    const { formulas } = await fill();
    const id = `${formulas[1]!.id}:recto`;
    const before = await readAll(db);
    const entry = await recordReview(db, id, 'easy', TODAY, NOW + 5);
    expect((await db.items.get(id))!.due).toBe(addDays(TODAY, 3));
    expect((await db.days.get(TODAY))!).toEqual({ date: TODAY, reviews: 3, correct: 2 });
    await undoReview(db, entry!);
    expect(await readAll(db)).toEqual(before);
  });

  it('annuler la seule réponse du jour efface la journée de la série', async () => {
    const chapter = await addChapter(db, 'maths', 'A');
    const [card] = await addCards(db, chapter, [content()]);
    const entry = await recordReview(db, `${card!.id}:recto`, 'good', TODAY, NOW);
    await undoReview(db, entry!);
    expect(await db.days.count()).toBe(0);
  });

  it('ignore une réponse pour une carte supprimée', async () => {
    expect(await recordReview(db, 'inconnue', 'good', TODAY)).toBeNull();
    expect(await db.days.count()).toBe(0);
  });

  it('corriger une fiche garde ses révisions', async () => {
    const { formulas } = await fill();
    const id = formulas[0]!.id;
    const before = await db.items.get(`${id}:recto`);
    await updateCard(db, id, content({ type: 'formule', question: 'Nouveau', answer: 'texte' }));
    expect((await db.cards.get(id))!.question).toBe('Nouveau');
    expect(await db.items.get(`${id}:recto`)).toEqual(before);
  });

  it('supprimer un chapitre supprime ses cours, ses fiches et ses révisions', async () => {
    const { maths, words } = await fill();
    await deleteChapter(db, maths.id);
    expect(await db.courses.count()).toBe(0);
    expect(await db.quizzes.count()).toBe(0);
    expect((await db.cards.toArray()).map((c) => c.id)).toEqual([words[0]!.id]);
    await deleteCard(db, words[0]!.id);
    expect(await db.items.count()).toBe(0);
  });

  it('vide le programme quand un nouveau contrôle suit un contrôle passé', async () => {
    const { spanish } = await fill();
    await setExamDate(db, 'espagnol', addDays(TODAY, 9), TODAY); // simple changement de date
    expect((await db.chapters.get(spanish.id))!.examMode).toBe(true);
    const later = addDays(TODAY, 20);
    await setExamDate(db, 'espagnol', addDays(later, 10), later);
    expect((await db.chapters.get(spanish.id))!.examMode).toBe(false);
    expect(await db.subjects.get('espagnol')).toEqual({
      id: 'espagnol',
      examDate: addDays(later, 10),
      examSince: later,
    });
  });

  it('oublie le journal des jours passés', async () => {
    await fill();
    await prepare(db, NOW + 24 * 3600 * 1000);
    expect(await db.journal.count()).toBe(0);
  });
});

describe('sauvegarde', () => {
  it('restaure exactement les mêmes données dans une appli vide', async () => {
    await fill();
    const original = await readAll(db);
    const backup = readOk(await exportText());

    const other = new RevisionDb(`test-${counter++}`);
    await prepare(other, NOW);
    await replaceAll(other, backup.data);
    const restored = await readAll(other);
    await other.delete();

    const sorted = (data: typeof original) => ({
      ...data,
      subjects: [...data.subjects].sort((a, b) => a.id.localeCompare(b.id)),
      items: [...data.items].sort((a, b) => a.id.localeCompare(b.id)),
      cards: [...data.cards].sort((a, b) => a.id.localeCompare(b.id)),
      settings: { ...data.settings, lastBackupAt: NOW },
    });
    expect(sorted(restored)).toEqual(sorted(original));
    expect(restored.cards.some((c) => c.answer === '$\\Delta = b^2 - 4ac$')).toBe(true);
  });

  it('remplace tout : rien de l’ancien contenu ne reste', async () => {
    const empty = await exportText();
    await fill();
    await saveDraft(db, { texte: 'en cours' });
    await replaceAll(db, readOk(empty).data);
    const data = await readAll(db);
    expect([data.chapters, data.cards, data.items, data.days, data.journal]).toEqual([
      [], [], [], [], [],
    ]);
    expect(await db.values.get('brouillon')).toBeUndefined();
    expect(data.subjects).toHaveLength(4);
  });

  it('refuse un fichier étranger ou abîmé avec un message clair', async () => {
    await fill();
    const text = await exportText();
    const message = (value: string) => {
      const reading = readBackup(value);
      return reading.ok ? 'accepté' : reading.message;
    };
    expect(message('pas du JSON')).toContain('abîmé');
    expect(message(text.slice(0, -40))).toContain('abîmé');
    expect(message('{"autre":"fichier"}')).toContain('n’est pas une sauvegarde de Mes révisions');
    expect(message('[]')).toContain('n’est pas une sauvegarde');
    expect(message(text.replace('"version":1', '"version":2'))).toContain('plus récente');
    expect(message(text.replace(`"date":"${TODAY}"`, '"date":"hier"'))).toContain('champ « date »');
    expect(message(text.replace('"ease":2.5', '"ease":"facile"'))).toContain('champ « ease »');
    expect(message('pas du JSON')).toContain('Rien n’a été modifié');
  });

  it('répare une sauvegarde où il manque des révisions ou des matières', async () => {
    const { maths } = await fill();
    const raw = JSON.parse(await exportText()) as Backup;
    raw.data.items = raw.data.items.filter((item) => item.direction === 'recto');
    raw.data.subjects = raw.data.subjects.filter((subject) => subject.id !== 'anglais');
    raw.data.cards.push({ ...raw.data.cards[0]!, id: 'orpheline', chapterId: 'disparu' });
    const { data } = readOk(JSON.stringify(raw));
    expect(data.items).toHaveLength(4);
    expect(new Set(data.items.map((item) => item.id)).size).toBe(4);
    expect(data.subjects).toHaveLength(4);
    expect(data.cards.map((card) => card.id)).not.toContain('orpheline');
    expect(data.chapters.map((chapter) => chapter.id)).toContain(maths.id);
  });

  it('n’importe que les champs connus', async () => {
    await fill();
    const raw = JSON.parse(await exportText()) as Backup;
    (raw.data.cards[0] as unknown as Record<string, unknown>).intrus = '<script>';
    expect(JSON.stringify(readOk(JSON.stringify(raw)).data)).not.toContain('intrus');
  });

  it('donne au fichier un nom daté', () => {
    expect(backupFileName(NOW)).toBe('mes-revisions-2027-01-04.json');
  });

  it('considère le fichier restauré comme la dernière sauvegarde', async () => {
    await fill();
    await replaceAll(db, readOk(await exportText(NOW - 1000)).data);
    expect((await getSettings(db))!.lastBackupAt).toBe(NOW - 1000);
  });
});

describe('rappel de sauvegarde', () => {
  const settings = defaultSettings(NOW);

  it('arrive au bout de 7 jours, seulement s’il y a des fiches', () => {
    expect(isBackupDue(settings, true, addDays(TODAY, 6))).toBe(false);
    expect(isBackupDue(settings, true, addDays(TODAY, 7))).toBe(true);
    expect(isBackupDue(settings, false, addDays(TODAY, 30))).toBe(false);
  });

  it('repart de la dernière sauvegarde, et « Plus tard » le reporte au lendemain', () => {
    const saved = { ...settings, lastBackupAt: NOW + 7 * 86_400_000 };
    expect(isBackupDue(saved, true, addDays(TODAY, 10))).toBe(false);
    expect(isBackupDue(saved, true, addDays(TODAY, 14))).toBe(true);
    const snoozed = { ...settings, backupSnoozedOn: addDays(TODAY, 8) };
    expect(isBackupDue(snoozed, true, addDays(TODAY, 8))).toBe(false);
    expect(isBackupDue(snoozed, true, addDays(TODAY, 9))).toBe(true);
  });
});
