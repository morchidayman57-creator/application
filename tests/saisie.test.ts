import { describe, expect, it } from 'vitest';
import { exampleReply } from '../src/claude/prompt';
import { readReply } from '../src/claude/readReply';
import {
  formatEquation,
  formatPlainFormula,
  formatSymbol,
  plainEquation,
  plainFormula,
  plainText,
  wrapBareLatex,
} from '../src/domain/formulaInput';
import { formulaProblems, renderFormula, splitMath } from '../src/domain/formulas';
import { insertSnippet, SNIPPETS } from '../src/domain/snippets';
import { SUBJECTS, usesLatex } from '../src/domain/subjects';
import { checkCard, plainCard, tidyCard } from '../src/domain/validate';
import { content } from './outils';

const tex = String.raw;

/** Ce que l'on voit à l'écran, sans le code d'origine que KaTeX garde pour VoiceOver. */
const look = (text: string) =>
  splitMath(text).map((segment) => {
    if (segment.kind === 'text') return segment.value;
    const rendered = renderFormula(segment.value, segment.display);
    return rendered.ok ? rendered.html.replace(/<annotation[^]*?<\/annotation>/, '') : 'illisible';
  });

describe('équations chimiques tapées simplement', () => {
  it('met en forme les indices, les charges et la flèche', () => {
    expect(formatEquation('CH4 + 2 O2 -> CO2 + 2 H2O')).toBe(
      tex`$\ce{CH4 + 2 O2 -> CO2 + 2 H2O}$`,
    );
    expect(formatEquation('Fe³⁺ + 3 HO⁻ → Fe(OH)₃')).toBe(tex`$\ce{Fe^3+ + 3 HO^- -> Fe(OH)3}$`);
    expect(formatEquation(tex`$\ce{H2O}$`)).toBe(tex`$\ce{H2O}$`);
    expect(formatEquation('Une phrase')).toBe('Une phrase');
  });

  it.each([
    ['CH4 + 2 O2 --> CO2 + 2 H2O', 'CH4 + 2 O2 -> CO2 + 2 H2O'],
    ['CH4 + 2 O2 —> CO2 + 2 H2O', 'CH4 + 2 O2 -> CO2 + 2 H2O'],
    ['CH4+2O2=>CO2+2H2O', 'CH4+2O2 -> CO2+2H2O'],
    ['N2 + 3 H2 <-> 2 NH3', 'N2 + 3 H2 <=> 2 NH3'],
    ['N2 + 3 H2 ⇄ 2 NH3', 'N2 + 3 H2 <=> 2 NH3'],
    ['AH + H2O = A- + H3O+', 'AH + H2O = A- + H3O+'],
  ])('comprend la flèche de « %s »', (typed, expected) => {
    expect(formatEquation(typed)).toBe(`$\\ce{${expected}}$`);
  });

  it.each([
    ['Cu2+ + 2 e- -> Cu', 'Cu^2+ + 2 e- -> Cu'],
    ['2Al3+(aq) + 6 HO- -> 2 Al(OH)3', '2Al^3+(aq) + 6 HO- -> 2 Al(OH)3'],
    ['Ba2+ + SO42- -> BaSO4', 'Ba^2+ + SO4^2- -> BaSO4'],
    ['Fe(CN)63- + e- -> Fe(CN)64-', 'Fe(CN)6^3- + e- -> Fe(CN)6^4-'],
    ['NH4+ + HO- -> NH3 + H2O', 'NH4+ + HO- -> NH3 + H2O'],
    ['MnO4- + 5 Fe2+ -> Mn2+ + 5 Fe3+', 'MnO4- + 5 Fe^2+ -> Mn^2+ + 5 Fe^3+'],
    ['4 Fe + 3 O2 -> 2 Fe2O3', '4 Fe + 3 O2 -> 2 Fe2O3'],
  ])('place les charges de « %s »', (typed, expected) => {
    expect(formatEquation(typed)).toBe(`$\\ce{${expected}}$`);
  });

  it('laisse une égalité entre des mots en texte', () => {
    expect(formatEquation('masse des réactifs = masse des produits')).toBe(
      'masse des réactifs = masse des produits',
    );
  });

  it('se modifie sans voir son code', () => {
    const typed = 'CH4 + 2 O2 -> CO2 + 2 H2O';
    expect(plainEquation(formatEquation(typed))).toBe(typed);
    expect(plainEquation('Une phrase')).toBe('Une phrase');
  });
});

describe('formules tapées simplement', () => {
  it('ajoute les signes $ oubliés autour d’une formule seule, pas autour d’une phrase', () => {
    expect(wrapBareLatex(tex`\frac{a}{b} = 2`)).toBe(tex`$\frac{a}{b} = 2$`);
    expect(wrapBareLatex(tex`On calcule \frac{a}{b}`)).toBe(tex`On calcule \frac{a}{b}`);
    expect(wrapBareLatex('Pas de formule')).toBe('Pas de formule');
  });

  it.each([
    ['U = R * I', '$U = R × I$'],
    ['U=R*I', '$U=R × I$'],
    ['b² - 4ac', '$b^2 - 4ac$'],
    ['PV = nRT', '$PV = nRT$'],
    ['cos(a+b)', tex`$\cos (a+b)$`],
    ['√(a+b) <= 3', tex`$\sqrt{a+b} ≤ 3$`],
    ['x ∈ ℝ^*', '$x ∈ ℝ^*$'],
    ['c = 3 × 10⁻³', '$c = 3 × 10^{-3}$'],
    ['10⁶', '$10^6$'],
    ['x² = 4 <=> x = +/-2', '$x^2 = 4 ⇔ x = ±2$'],
    ['a = b => b = a', '$a = b ⇒ b = a$'],
    ['f’(x) = u’v + uv’', '$f’(x) = u’v + uv’$'],
    [tex`\frac{a}{b}`, tex`$\frac{a}{b}$`],
    [tex`P = \frac{nRT}{V}`, tex`$P = \frac{nRT}{V}$`],
    [
      tex`vitesse = \frac{distance}{durée du trajet}`,
      tex`$\text{vitesse} = \frac{\text{distance}}{\text{durée du trajet}}$`,
    ],
    [
      tex`Pour tout x réel, \sqrt{x²} = |x|`,
      tex`$\text{Pour tout } x \text{ réel}, \sqrt{x^2} = |x|$`,
    ],
    ['$x$ = 2', '$x$ = 2'],
  ])('met en forme « %s »', (typed, expected) => {
    const formatted = formatPlainFormula(typed);
    expect(formatted).toBe(expected);
    expect(formulaProblems(formatted)).toEqual([]);
  });

  it.each(['x = 2 ou x = 3', 'aire = base × hauteur', 'Une phrase', '42', ''])(
    'laisse « %s » en texte',
    (typed) => {
      expect(formatPlainFormula(typed)).toBe(typed);
    },
  );

  it('signale une formule inachevée au lieu de la cacher', () => {
    expect(formulaProblems(formatPlainFormula(tex`\frac{a}{`))[0]).toContain('illisible');
  });

  it('écrit un symbole seul comme dans la formule', () => {
    expect(['U', 'Ec', 'Δt', 'ρ', 'x_1', '$R$'].map(formatSymbol)).toEqual([
      '$U$',
      '$Ec$',
      '$Δt$',
      '$ρ$',
      '$x_1$',
      '$R$',
    ]);
    expect(formatSymbol('')).toBe('');
  });
});

describe('formules à modifier', () => {
  it.each([
    [tex`$U = R \times I$`, 'U = R × I'],
    [tex`$\Delta = b^2 - 4ac$`, 'Δ = b^2 - 4ac'],
    [tex`$A = \pi r^2$`, 'A = πr^2'],
    [tex`$x \in \mathbb{R}$`, 'x ∈ ℝ'],
    [tex`$\text{vitesse} = \frac{\text{distance}}{\text{temps}}$`, tex`vitesse = \frac{distance}{temps}`],
    [tex`$x = \dfrac{-b \pm \sqrt{\Delta}}{2a}$`, tex`x = \dfrac{-b ± \sqrt{Δ}}{2a}`],
    // « mgh » passerait pour un mot : on garde alors les signes $.
    ['$E_p = mgh$', '$E_p = mgh$'],
    ['Une phrase', 'Une phrase'],
  ])('montre %s sous la forme « %s »', (stored, shown) => {
    expect(plainFormula(stored)).toBe(shown);
    expect(look(formatPlainFormula(shown))).toEqual(look(stored));
  });

  it('simplifie les formules d’une phrase sans changer leur affichage', () => {
    const stored = tex`Si $\Delta \geq 0$, alors $x_1 = \dfrac{-b - \sqrt{\Delta}}{2a}$. Prix : 5 \$.`;
    const shown = plainText(stored);
    expect(shown).toBe(tex`Si $Δ ≥ 0$, alors $x_1 = \dfrac{-b - \sqrt{Δ}}{2a}$. Prix : 5 \$.`);
    expect(look(shown)).toEqual(look(stored));
  });

  it('ouvrir puis enregistrer une fiche ne change rien à l’écran', () => {
    for (const { id, kind } of SUBJECTS) {
      const latex = usesLatex(kind);
      const reply = readReply(exampleReply(id), kind);
      if (!reply.ok) throw new Error(reply.message);
      for (const card of reply.cards) {
        const saved = tidyCard(plainCard(card, latex), latex);
        const texts = (c: typeof card) => [
          c.question, c.answer, c.hint, c.note, ...c.steps, ...c.distractors, ...c.accepted,
          ...c.units.flatMap((unit) => [unit.symbol, unit.quantity, unit.unit]),
        ];
        if (latex) expect(texts(saved).map(look)).toEqual(texts(card).map(look));
        else expect(saved).toEqual(card);
      }
    }
  });
});

describe('barre de symboles', () => {
  const find = (name: string) => [...SNIPPETS.maths, ...SNIPPETS.sciences].find((s) => s.name === name)!;
  /** « | » marque le curseur, ou les deux bouts de la sélection. */
  const press = (name: string, source: string, alone = false) => {
    const [head = '', ...rest] = source.split('|');
    const middle = rest.length > 1 ? rest[0]! : '';
    const tail = rest.at(-1) ?? '';
    const start = head.length;
    const edit = insertSnippet(head + middle + tail, start, start + middle.length, find(name), alone);
    const { text, selectionStart, selectionEnd } = edit;
    if (selectionStart === selectionEnd) {
      return `${text.slice(0, selectionStart)}|${text.slice(selectionStart)}`;
    }
    return `${text.slice(0, selectionStart)}|${text.slice(selectionStart, selectionEnd)}|${text.slice(selectionEnd)}`;
  };

  it('écrit les symboles tels quels, avec les bonnes espaces', () => {
    expect(press('Multiplié par', 'U = R|', true)).toBe('U = R × |');
    expect(press('Multiplié par', 'U = R |', true)).toBe('U = R × |');
    expect(press('Multiplié par', 'a| b', true)).toBe('a × |b');
    expect(press('Delta', 'Calcule |')).toBe('Calcule Δ|');
  });

  it('entoure de $ une formule placée dans une phrase', () => {
    expect(press('Fraction', 'Calcule |')).toBe(tex`Calcule $\frac{|a|}{b}$`);
    expect(press('Fraction', 'Calcule |x + 1|')).toBe(tex`Calcule $\frac{|x + 1|}{b}$`);
    expect(press('Puissance', 'Dérive x|')).toBe('Dérive $x^{|2|}$');
    expect(press('Racine carrée', '$x = |$')).toBe(tex`$x = \sqrt{|x|}$`);
  });

  it('n’ajoute pas de $ dans un champ réservé à une formule', () => {
    expect(press('Fraction', 'v = |', true)).toBe(tex`v = \frac{|a|}{b}`);
    expect(press('Puissance', 'E = mc|', true)).toBe('E = mc^{|2|}');
  });

  it('chaque raccourci donne une formule lisible', () => {
    for (const snippet of [...SNIPPETS.maths, ...SNIPPETS.sciences]) {
      const { text } = insertSnippet('x', 1, 1, snippet, true);
      const complete = /[×≠≤≥±∈] $/.test(text) ? `${text}y` : text;
      expect(renderFormula(complete, false).ok, snippet.name).toBe(true);
    }
  });
});

describe('fiche remise au propre', () => {
  it('cache le mot manquant d’une phrase entière', () => {
    const card = content({ type: 'trou', question: 'Ayer fuimos y fui al cine.', answer: 'fui ' });
    const tidy = tidyCard(card, false);
    expect(tidy).toMatchObject({ question: 'Ayer fuimos y ___ al cine.', answer: 'fui' });
    expect(checkCard(tidy, false).problems).toEqual([]);
  });

  it('trouve le mot manquant même si l’apostrophe est différente', () => {
    const hidden = (question: string, answer: string) =>
      tidyCard(content({ type: 'trou', question, answer }), false).question;
    expect(hidden('I don’t know.', "don't")).toBe('I ___ know.');
    expect(hidden("I don't know.", 'don’t / do not')).toBe('I ___ know.');
  });

  it('signale un mot manquant introuvable', () => {
    const card = tidyCard(content({ type: 'trou', question: 'Ayer voy.', answer: 'fui' }), false);
    expect(checkCard(card, false).problems).toHaveLength(1);
  });

  it('retire les lignes vides', () => {
    const card = content({ type: 'qcm', answer: 'a', distractors: ['b', ' ', ''] });
    expect(tidyCard(card, true).distractors).toEqual(['b']);
  });
});
