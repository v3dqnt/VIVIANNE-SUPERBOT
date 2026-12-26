/** Formulas as a model writes them (LaTeX), in letters a text can hold. What it does not know stays as its name. */
const SIGNS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ',
  upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', ast: '∗', star: '⋆', circ: '∘', bullet: '•', oplus: '⊕', otimes: '⊗',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝', ll: '≪', gg: '≫',
  to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⇒', iff: '⇔', mapsto: '↦', uparrow: '↑', downarrow: '↓', longrightarrow: '⟶',
  infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅', setminus: '∖',
  land: '∧', wedge: '∧', lor: '∨', vee: '∨', neg: '¬', lnot: '¬', therefore: '∴', because: '∵', angle: '∠', perp: '⊥', parallel: '∥', mid: '|', prime: '′', degree: '°', hbar: 'ℏ', ell: 'ℓ', Re: 'ℜ', Im: 'ℑ', aleph: 'ℵ',
  sum: '∑', prod: '∏', int: '∫', iint: '∬', iiint: '∭', oint: '∮', ldots: '…', cdots: '⋯', dots: '…', vdots: '⋮', ddots: '⋱', langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉',
  quad: '  ', qquad: '    ', lbrace: '{', rbrace: '}', backslash: '\\', Vert: '‖', vert: '|', checkmark: '✓',
};
const UP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾', n: 'ⁿ', i: 'ⁱ', a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', k: 'ᵏ', m: 'ᵐ', t: 'ᵗ', x: 'ˣ', y: 'ʸ', T: 'ᵀ', '′': '′', '∘': '°', '*': '*', '∗': '*' };
const DOWN: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ' };
const BOARD: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ', E: '𝔼' };
const ACCENTS: Record<string, string> = { hat: '\u0302', bar: '\u0304', overline: '\u0305', vec: '\u20d7', dot: '\u0307', ddot: '\u0308', tilde: '\u0303' };

const small = (text: string, table: Record<string, string>) => ([...text].every((c) => table[c]) ? [...text].map((c) => table[c]).join('') : null);
export const raised = (text: string) => small(text, UP) ?? (text.length > 1 ? `^(${text})` : `^${text}`);
export const lowered = (text: string) => small(text, DOWN) ?? (text.length > 1 ? `_(${text})` : `_${text}`);
const whole = (text: string) => (/^[\p{L}\p{N}.]*$/u.test(text) || /^\([^()]*\)$/.test(text) ? text : `(${text})`);

export function math(source: string): string {
  let at = 0;
  /** What a command takes: a group in braces, a command, or one character. */
  function taken(): string {
    while (source[at] === ' ') at++;
    if (source[at] === '{') {
      at++;
      return through('}');
    }
    if (source[at] === '\\') return command();
    return at < source.length ? source[at++]! : '';
  }
  function option(): string {
    if (source[at] !== '[') return '';
    at++;
    return through(']');
  }
  function command(): string {
    at++;
    const name = /^[a-zA-Z]+/.exec(source.slice(at, at + 24))?.[0];
    if (!name) {
      const sign = source[at++] ?? '';
      return sign === '\\' ? '\n' : [',', ':', ';', ' '].includes(sign) ? ' ' : sign === '!' ? '' : sign === '|' ? '‖' : sign;
    }
    at += name.length;
    if (/^(d|t|c)?frac$/.test(name)) {
      const above = taken();
      return `${whole(above)}/${whole(taken())}`;
    }
    if (name === 'sqrt') {
      const root = option();
      return `${root ? (small(root, UP) ?? '') : ''}√${whole(taken())}`;
    }
    if (name === 'binom') return `C(${taken()}, ${taken()})`;
    if (['text', 'textbf', 'textit', 'mathrm', 'mathbf', 'mathit', 'mathsf', 'mathcal', 'boldsymbol', 'operatorname', 'mbox', 'underline', 'boxed', 'pmb', 'bm'].includes(name)) return taken();
    if (name === 'mathbb') {
      const set = taken();
      return BOARD[set] ?? set;
    }
    if (ACCENTS[name]) return `${taken()}${ACCENTS[name]}`;
    if (name === 'left' || name === 'right' || /^[bB]igg?[lr]?$/.test(name)) {
      if (source[at] === '.') at++;
      return '';
    }
    if (name === 'begin' || name === 'end') {
      taken();
      return '';
    }
    if (['displaystyle', 'limits', 'nolimits', 'textstyle', 'nonumber', 'notag'].includes(name)) return '';
    return SIGNS[name] ?? name;
  }
  function through(end: string): string {
    let out = '';
    while (at < source.length && source[at] !== end) {
      const c = source[at]!;
      if (c === '\\') out += command();
      else if (c === '{') out += taken();
      else if (c === '^' || c === '_') {
        at++;
        out += (c === '^' ? raised : lowered)(taken());
      } else {
        at++;
        out += c === '&' || c === '~' ? ' ' : c === '\n' ? ' ' : c === '}' ? '' : c;
      }
    }
    at++;
    return out;
  }
  return through('').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}
