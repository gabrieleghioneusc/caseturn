/**
 * A tiny arithmetic evaluator: numbers, names, + - * / and parentheses. No eval(), so formulas from the model and
 * expressions from the interviewer's calculator can't run code.
 */

type Tok = { t: "num"; v: number } | { t: "name"; v: string } | { t: "op"; v: string };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src.replace(/,(?=\d{3}\b)/g, ""); // 1,200 -> 1200
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) { out.push({ t: "num", v: Number(num[0]) }); i += num[0].length; continue; }
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i));
    if (name) { out.push({ t: "name", v: name[0] }); i += name[0].length; continue; }
    if ("+-*/()".includes(c)) { out.push({ t: "op", v: c }); i++; continue; }
    throw new Error(`Unexpected "${c}"`);
  }
  return out;
}

/** Evaluates `src` with `vars`. Throws on unknown names, bad syntax, division by zero or a non-finite result. */
export function evaluate(src: string, vars: Record<string, number> = {}): number {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;

  function primary(): number {
    const tk = toks[p++];
    if (!tk) throw new Error("Unexpected end");
    if (tk.t === "num") return tk.v;
    if (tk.t === "name") {
      if (!(tk.v in vars)) throw new Error(`Unknown name "${tk.v}"`);
      return vars[tk.v];
    }
    if (tk.v === "(") {
      const v = sum();
      if (!isOp(")")) throw new Error("Missing )");
      p++;
      return v;
    }
    if (tk.v === "-") return -primary();
    if (tk.v === "+") return primary();
    throw new Error(`Unexpected "${tk.v}"`);
  }
  function product(): number {
    let v = primary();
    while (isOp("*") || isOp("/")) {
      const op = toks[p++].v;
      const r = primary();
      if (op === "/" && r === 0) throw new Error("Division by zero");
      v = op === "*" ? v * r : v / r;
    }
    return v;
  }
  function sum(): number {
    let v = product();
    while (isOp("+") || isOp("-")) {
      const op = toks[p++].v;
      const r = product();
      v = op === "+" ? v + r : v - r;
    }
    return v;
  }

  const v = sum();
  if (p < toks.length) throw new Error(`Unexpected "${toks[p].v}"`);
  if (!Number.isFinite(v)) throw new Error("Result is not a finite number");
  return v;
}

/** Names a formula uses. */
export function namesIn(src: string): string[] {
  try {
    return tokenize(src).flatMap((t) => (t.t === "name" ? [t.v] : []));
  } catch {
    return [];
  }
}

/** True when a and b agree to within 0.5% (or 0.01 absolute, for values near zero). */
export function close(a: number, b: number) {
  return Math.abs(a - b) <= Math.max(0.01, 0.005 * Math.max(Math.abs(a), Math.abs(b)));
}
