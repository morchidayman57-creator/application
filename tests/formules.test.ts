import { describe, expect, it } from 'vitest';
import {
  formulaProblems,
  isLatexCommand,
  renderFormula,
  splitMath,
} from '../src/domain/formulas';

const tex = String.raw;
const visible = (html: string) =>
  html
    .replace(/<math[\s\S]*?<\/math>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\u200B/g, '');

describe('formules', () => {
  it('affiche les formules courantes de maths et de physique', () => {
    const formulas = [
      tex`\Delta = b^2 - 4ac`,
      tex`x = \dfrac{-b \pm \sqrt{\Delta}}{2a}`,
      tex`\vec{AB} \cdot \vec{AC} = \|\vec{AB}\| \times \|\vec{AC}\| \cos(\widehat{BAC})`,
      tex`\lim_{x \to +\infty} \frac{1}{x} = 0`,
      tex`\begin{cases} 2x + y = 3 \\ x - y = 0 \end{cases}`,
      tex`f'(x) = \sum_{k=0}^{n} \binom{n}{k} x^k`,
      tex`x \in \mathbb{R} \setminus \{0\} \Leftrightarrow x \neq 0`,
      tex`E_c = \frac{1}{2} m v^2 \quad \text{en joules (J)}`,
      tex`\Delta E = 3{,}2 \times 10^{-19}\ \text{J}`,
    ];
    for (const formula of formulas) expect(renderFormula(formula, false).ok, formula).toBe(true);
  });

  it('affiche les équations chimiques avec leurs flèches et leurs charges', () => {
    for (const equation of [
      tex`\ce{CH4 + 2 O2 -> CO2 + 2 H2O}`,
      tex`\ce{Cu^2+ + 2 e- <=> Cu}`,
      tex`\ce{MnO4- + 8 H+ + 5 Fe^2+ -> Mn^2+ + 5 Fe^3+ + 4 H2O}`,
      tex`\ce{^{14}_{6}C -> ^{14}_{7}N + ^{0}_{-1}e}`,
    ]) {
      expect(renderFormula(equation, true).ok, equation).toBe(true);
    }
  });

  it('garde la virgule des nombres décimaux collée aux chiffres', () => {
    const rendered = renderFormula('g = 9,81', false);
    expect(rendered.ok && rendered.html).toContain('9{,}81');
    const list = renderFormula('(1, 2)', false);
    expect(list.ok && list.html).not.toContain('{,}');
  });

  it('ne perd pas le signe %, même sans barre oblique', () => {
    for (const formula of ['t = 20 %', tex`t = 20\ \%`, tex`\frac{25}{100} = 25 % \text{ du total}`]) {
      const rendered = renderFormula(formula, false);
      expect(rendered.ok && visible(rendered.html), formula).toContain('%');
    }
  });

  it('comprend la ponctuation du clavier de l’iPhone', () => {
    const look = (tex: string) => {
      const result = renderFormula(tex, false);
      return result.ok ? result.html.replace(/<annotation[^]*?<\/annotation>/, '') : 'illisible';
    };
    expect(look('f’(x) = 2x')).toBe(look("f'(x) = 2x"));
    expect(look('f’’(x) = 2')).toBe(look("f''(x) = 2"));
    expect(look('f”(x) = 2')).toBe(look("f''(x) = 2"));
    expect(look('x – 3 = 0')).toBe(look('x - 3 = 0'));
    expect(look('x^2’ = 2x')).toContain('′');
    // Dans les mots d'une formule, l'apostrophe et le tiret restent tels quels.
    expect(look('\\text{l’aller–retour}')).toContain('l’aller–retour');
  });

  it('accepte les symboles écrits sans code', () => {
    const rendered = renderFormula('Δt ≥ 3 µ × π, x ∈ ℝ', false);
    expect(rendered.ok && visible(rendered.html)).toBe('Δt≥3μ×π,x∈R');
  });

  it('sépare le texte et les formules', () => {
    expect(splitMath('Si $a>0$, alors $$b=1$$ fin')).toEqual([
      { kind: 'text', value: 'Si ' },
      { kind: 'math', value: 'a>0', display: false },
      { kind: 'text', value: ', alors ' },
      { kind: 'math', value: 'b=1', display: true },
      { kind: 'text', value: ' fin' },
    ]);
    expect(splitMath(tex`\(x\) et \[y\]`).filter((s) => s.kind === 'math')).toHaveLength(2);
  });

  it('laisse tranquille un signe $ isolé ou protégé', () => {
    expect(splitMath(tex`Il coûte 5 \$ et 3 \$`)).toEqual([
      { kind: 'text', value: 'Il coûte 5 $ et 3 $' },
    ]);
    expect(splitMath('Prix : 5 $')).toEqual([{ kind: 'text', value: 'Prix : 5 $' }]);
  });

  it('signale les formules illisibles ou mal entourées', () => {
    expect(formulaProblems(tex`Calcule $\frac{1}{$`)).toHaveLength(1);
    expect(formulaProblems(tex`Le résultat est \frac{1}{2}.`)[0]).toContain('n’est pas entre');
    expect(formulaProblems('$x^2 sans fin')[0]).toContain('signe $');
    expect(formulaProblems(tex`$\frac{1}{2}$ et $\sqrt{2}$`)).toEqual([]);
  });

  it('n’interprète jamais le contenu comme du HTML', () => {
    const rendered = renderFormula(tex`\text{<img src=x onerror=alert(1)>}`, false);
    expect(rendered.ok && rendered.html).not.toContain('<img');
    // Un lien piégé reste du simple texte : aucune balise <a>, aucun attribut href.
    const link = renderFormula(tex`\href{javascript:alert(1)}{x}`, false);
    expect(link.ok && link.html).not.toMatch(/<a[\s>]|\shref=/);
  });

  it('reconnaît les commandes LaTeX', () => {
    expect(['frac', 'times', 'theta', 'neq', 'right', 'ce'].every(isLatexCommand)).toBe(true);
    expect(['nune', 'table', 'racine', 'fin'].some(isLatexCommand)).toBe(false);
  });

  it('le rendu contient bien les symboles attendus', () => {
    const rendered = renderFormula(tex`U = R \times I`, false);
    expect(rendered.ok && visible(rendered.html)).toBe('U=R×I');
  });
});
