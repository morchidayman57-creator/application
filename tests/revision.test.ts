import { describe, expect, it } from 'vitest';
import { acceptedAnswers, checkAnswer, markAccents } from '../src/domain/answer';
import { duplicateKey, itemsForCards, spokenText } from '../src/domain/cards';
import { pickQuestions, shuffledChoices } from '../src/domain/quiz';
import { answerCurrent, dropCard, RETRY_GAP, startSession } from '../src/domain/session';
import { progressOf, streakOf, weekOf } from '../src/domain/stats';
import { card, content, freshItems, item, seededRandom, seen } from './outils';

const TODAY = '2027-01-06';

describe('réponses écrites', () => {
  const check = (typed: string, ...accepted: string[]) =>
    checkAnswer(typed, accepted.flatMap((a) => acceptedAnswers(content({ answer: a }), 'answer')));

  it('accepte une réponse exacte, sans tenir compte des majuscules ni de la ponctuation', () => {
    expect(check('  Tengo   hambre ', 'Tengo hambre.').verdict).toBe('juste');
    expect(check('como estás', '¿Cómo estás?').verdict).toBe('accent');
    expect(check('cómo estás', '¿Cómo estás?').verdict).toBe('juste');
    expect(check('I don’t know', "I don't know").verdict).toBe('juste');
  });

  it('signale un accent oublié ou en trop sans compter la réponse fausse', () => {
    expect(check('esta', 'está')).toEqual({ verdict: 'accent', expected: 'está' });
    expect(check('fué', 'fue').verdict).toBe('accent');
    expect(check('manana', 'mañana').verdict).toBe('accent');
  });

  it('compte faux une vraie erreur', () => {
    expect(check('estoy', 'está').verdict).toBe('faux');
    expect(check('', 'está').verdict).toBe('faux');
    expect(check('la playa', 'el playa').verdict).toBe('faux');
  });

  it('accepte chaque variante séparée par une barre', () => {
    expect(check('el carro', 'el coche / el carro').verdict).toBe('juste');
    expect(check('went', 'went (irregular)').verdict).toBe('juste');
  });

  it('accepte les infinitifs anglais avec ou sans « to »', () => {
    expect(checkAnswer('go', ['to go'], { english: true }).verdict).toBe('juste');
    expect(checkAnswer('to go', ['go'], { english: true }).verdict).toBe('juste');
    expect(checkAnswer('go', ['to go']).verdict).toBe('faux');
  });

  it('utilise les autres réponses prévues sur la fiche', () => {
    const c = content({ answer: 'Tengo hambre.', accepted: ['Yo tengo hambre.'] });
    expect(checkAnswer('yo tengo hambre', acceptedAnswers(c, 'answer')).verdict).toBe('juste');
  });

  it('met en valeur les lettres dont l’accent diffère', () => {
    const marked = (typed: string, expected: string) =>
      markAccents(typed, expected)
        .filter((letter) => letter.accent)
        .map((letter) => letter.text)
        .join('');
    expect(marked('como estas', '¿Cómo estás?')).toBe('óá');
    expect(marked('manana', 'mañana')).toBe('ñ');
    expect(marked('está', 'está')).toBe('');
  });
});

describe('séance', () => {
  it('fait revenir une carte ratée quelques cartes plus loin', () => {
    const session = answerCurrent(startSession(['a', 'b', 'c', 'd', 'e', 'f']), false);
    expect(session.queue.map((q) => q.itemId)).toEqual(['b', 'c', 'd', 'e', 'a', 'f']);
    expect(session.queue[RETRY_GAP]).toEqual({ itemId: 'a', retry: true });
    expect(session.done).toBe(0);
  });

  it('continue sans la carte supprimée pendant la séance', () => {
    let session = answerCurrent(startSession(['a', 'b', 'c']), false);
    session = dropCard(session, 'a');
    expect(session).toMatchObject({ total: 2, done: 0 });
    expect(session.queue.map((entry) => entry.itemId)).toEqual(['b', 'c']);
    expect(dropCard(session, 'inconnue')).toBe(session);
  });

  it('se termine seulement quand tout est réussi', () => {
    let session = startSession(['a', 'b']);
    session = answerCurrent(session, false);
    session = answerCurrent(session, true);
    expect(session.queue).toEqual([{ itemId: 'a', retry: true }]);
    session = answerCurrent(session, false);
    session = answerCurrent(session, true);
    expect(session).toMatchObject({ queue: [], done: 2, total: 2 });
  });
});

describe('QCM', () => {
  it('pose plus souvent les questions ratées', () => {
    const questions = [
      item('ratée', seen({ lapses: 3, due: '2027-02-01' })),
      ...Array.from({ length: 9 }, (_, i) => item(`ok${i}`, seen({ due: '2027-02-01' }))),
    ];
    const random = seededRandom(1);
    const drawn = new Map<string, number>();
    for (let i = 0; i < 1000; i++) {
      for (const q of pickQuestions(questions, 3, TODAY, random)) {
        drawn.set(q.cardId, (drawn.get(q.cardId) ?? 0) + 1);
      }
    }
    expect(drawn.get('ratée')!).toBeGreaterThan(2 * drawn.get('ok0')!);
  });

  it('ne pose jamais deux fois la même question dans un tirage', () => {
    const picked = pickQuestions(freshItems(12), 10, TODAY, seededRandom(4));
    expect(new Set(picked.map((q) => q.id)).size).toBe(10);
  });

  it('mélange les réponses en gardant une seule bonne', () => {
    const question = content({ type: 'qcm', answer: 'bonne', distractors: ['a', 'b', 'c'] });
    const random = seededRandom(7);
    const positions = new Set<number>();
    for (let i = 0; i < 50; i++) {
      const choices = shuffledChoices(question, random);
      expect(choices).toHaveLength(4);
      expect(choices.filter((c) => c.correct).map((c) => c.text)).toEqual(['bonne']);
      positions.add(choices.findIndex((c) => c.correct));
    }
    expect(positions.size).toBe(4);
  });
});

describe('fiches', () => {
  it('révise le vocabulaire dans les deux sens, tous les rectos d’abord', () => {
    const items = itemsForCards(
      [card('un', { type: 'vocabulaire' }), card('deux', { type: 'vocabulaire' })],
      100,
    );
    expect(items.map((i) => i.id)).toEqual(['un:recto', 'deux:recto', 'un:verso', 'deux:verso']);
    expect(items.map((i) => i.order)).toEqual([100, 101, 102, 103]);
  });

  it('sait quoi prononcer', () => {
    expect(spokenText(content({ type: 'vocabulaire', question: 'el coche / el carro' }))).toBe(
      'el coche',
    );
    expect(spokenText(content({ type: 'conjugaison', person: 'yo', answer: 'tengo' }))).toBe(
      'yo tengo',
    );
    expect(
      spokenText(content({ type: 'trou', question: 'Ayer ___ al cine.', answer: 'fui' })),
    ).toBe('Ayer fui al cine.');
    expect(spokenText(content({ type: 'formule' }))).toBeNull();
  });

  it('reconnaît deux fiches identiques malgré la ponctuation', () => {
    const a = content({ question: 'Qu’est-ce qu’une dérivée ?' });
    const b = content({ question: "qu'est-ce qu'une  dérivée?" });
    expect(duplicateKey(a)).toBe(duplicateKey(b));
    expect(duplicateKey(a)).not.toBe(duplicateKey(content({ question: 'Autre' })));
  });
});

describe('série de jours et progression', () => {
  const day = (date: string, reviews = 5) => ({ date, reviews, correct: 1 });

  it('compte les jours d’affilée', () => {
    const days = [day('2027-01-03'), day('2027-01-04'), day('2027-01-05'), day('2027-01-06')];
    expect(streakOf(days, TODAY)).toEqual({ count: 4, doneToday: true });
  });

  it('ne casse pas la série tant que la journée n’est pas finie', () => {
    expect(streakOf([day('2027-01-04'), day('2027-01-05')], TODAY)).toEqual({
      count: 2,
      doneToday: false,
    });
  });

  it('repart de zéro après un jour manqué', () => {
    expect(streakOf([day('2027-01-03'), day('2027-01-04')], TODAY).count).toBe(0);
    expect(streakOf([], TODAY)).toEqual({ count: 0, doneToday: false });
  });

  it('affiche la semaine du lundi au dimanche', () => {
    const week = weekOf([day('2027-01-05')], TODAY); // un mercredi
    expect(week[0]!.date).toBe('2027-01-04');
    expect(week.map((d) => d.active)).toEqual([false, true, false, false, false, false, false]);
    expect(week.findIndex((d) => d.isToday)).toBe(2);
    expect(weekOf([], '2027-01-10')[6]!.isToday).toBe(true); // un dimanche
  });

  it('calcule la part de cartes acquises', () => {
    const items = [
      item('a', seen({ interval: 15, due: '2027-02-01' })),
      item('b', seen({ interval: 1, due: TODAY })),
      item('c'),
    ];
    expect(progressOf(items)).toEqual({
      total: 3,
      learned: 1,
      learning: 1,
      fresh: 1,
      percent: 33,
    });
    expect(progressOf([]).percent).toBe(0);
  });
});
