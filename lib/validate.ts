import { cell, type CasePacket } from "./case";
import { close, evaluate, namesIn } from "./expr";
import { numbersIn, sameQuantity } from "./numbers";

/**
 * Checks a generated case before anyone sees it. Every problem is a plain sentence, so the same list goes back to
 * the model for one repair attempt and into the trace.
 */
export function validateCase(c: CasePacket, sourceUrls: string[] | null): string[] {
  const errors: string[] = [];
  const err = (s: string) => errors.push(s);

  // Exhibits: 2–3, unique ids, rectangular, topic-labelled.
  if (c.exhibits.length < 2 || c.exhibits.length > 3) err(`Needs 2 or 3 exhibits, has ${c.exhibits.length}.`);
  const ids = c.exhibits.map((e) => e.id);
  if (new Set(ids).size !== ids.length) err(`Exhibit ids repeat: ${ids.join(", ")}.`);
  for (const e of c.exhibits) {
    if (!e.topics.length) err(`Exhibit ${e.id} has no topic labels.`);
    if (!e.rows.length || !e.columns.length) err(`Exhibit ${e.id} is empty.`);
    if (new Set(e.rows.map((r) => r.label)).size !== e.rows.length) err(`Exhibit ${e.id} repeats a row label.`);
    for (const r of e.rows) {
      if (r.values.length !== e.columns.length) err(`Exhibit ${e.id}, row "${r.label}": ${r.values.length} values for ${e.columns.length} columns.`);
      if (r.values.some((v) => !Number.isFinite(v))) err(`Exhibit ${e.id}, row "${r.label}" has a value that isn't a number.`);
    }
  }

  // Variables point at real cells.
  const vars: Record<string, number> = {};
  for (const v of c.variables) {
    const value = cell(c, v.exhibit, v.row, v.column);
    if (value === undefined) err(`Variable ${v.name} points at ${v.exhibit} / "${v.row}" / "${v.column}", which doesn't exist.`);
    else vars[v.name] = value;
  }

  // Solution steps recompute to their stated values.
  const steps = c.solution.steps;
  if (steps.length < 2) err("The solution needs at least two calculation steps.");
  for (const s of steps) {
    if (s.name in vars) err(`Step name ${s.name} is already used.`);
    try {
      const got = evaluate(s.formula, vars);
      if (!close(got, s.value)) err(`Step "${s.label}": ${s.formula} = ${round(got)}, but the solution says ${s.value}.`);
      vars[s.name] = got;
    } catch (e) {
      err(`Step "${s.label}" formula "${s.formula}" can't be computed: ${(e as Error).message}.`);
    }
  }
  // At least one step must use exhibit data (otherwise the tables and solution are unrelated).
  const usesData = steps.some((s) => namesIn(s.formula).some((n) => c.variables.some((v) => v.name === n)));
  if (steps.length && !usesData) err("No solution step uses an exhibit value.");

  // Every case asks why profit fell, so the numbers must show it falling (a case once asked why profit fell while its
  // own tables showed it rising).
  for (const s of steps) {
    const v = vars[s.name];
    if (v === undefined || !/profit|earnings|income/i.test(s.label) || /margin|%|percent/i.test(s.label)) continue;
    if (/\bchange\b|differen|delta/i.test(s.label) && v > 0) err(`Step "${s.label}" is +${round(v)}, so profit rose, but the case asks why profit fell. Change the numbers (e.g. make costs grow faster than revenue) so profit is lower in the later period.`);
    if (/declin|drop|\bfall|fell|decreas|\bloss of\b/i.test(s.label) && v < 0) err(`Step "${s.label}" is ${round(v)}, so profit rose, but the case asks why profit fell. Change the numbers (e.g. make costs grow faster than revenue) so profit is lower in the later period.`);
  }
  for (const e of c.exhibits)
    for (const r of e.rows)
      if (/^(operating |net |gross )?(profit|income|earnings)\b/i.test(r.label) && !/margin|%|per /i.test(r.label) && r.values.length > 1 && r.values.at(-1)! > r.values[0])
        err(`Exhibit ${e.id}, row "${r.label}" goes from ${r.values[0]} to ${r.values.at(-1)}, so profit rose, but the case asks why profit fell. Change the numbers (e.g. make costs grow faster than revenue) so profit is lower in the later period.`);

  // Hints.
  if (c.hints.length < 2 || c.hints.length > 4) err(`Needs 2 to 4 hints, has ${c.hints.length}.`);

  // The opening must not give away computed results.
  const opening = numbersIn(`${c.situation} ${c.question}`);
  const dataValues = new Set(c.exhibits.flatMap((e) => e.rows.flatMap((r) => r.values)));
  for (const s of steps) {
    const v = vars[s.name];
    if (v === undefined || dataValues.has(v) || Math.abs(v) < 10) continue;
    if (opening.some((n) => Math.abs(n) >= 10 && !(n >= 1990 && n <= 2040) && sameQuantity(n, v))) err(`The situation or question gives away the result of "${s.label}" (${round(v)}).`);
  }

  // Real-world facts must cite a source the research actually returned.
  for (const f of c.realWorld) {
    if (!/^https?:\/\//.test(f.url)) err(`Real-world fact "${f.fact.slice(0, 60)}" has no valid link.`);
    else if (sourceUrls && !sourceUrls.map(bare).includes(bare(f.url))) err(`Real-world fact "${f.fact.slice(0, 60)}" cites a link the research didn't return: ${f.url}`);
  }
  if (!sourceUrls && c.realWorld.length) err("Real-world facts listed, but no research was done.");

  return errors;
}

/** Step values recomputed from the exhibits (never trust the model's stated values after validation). */
export function computeSteps(c: CasePacket) {
  const vars: Record<string, number> = {};
  for (const v of c.variables) {
    const value = cell(c, v.exhibit, v.row, v.column);
    if (value !== undefined) vars[v.name] = value;
  }
  return c.solution.steps.map((s) => {
    let value: number | null = null;
    try {
      value = evaluate(s.formula, vars);
      vars[s.name] = value;
    } catch {}
    return { ...s, value };
  });
}

const round = (n: number) => Math.round(n * 1000) / 1000;
/** A link without tracking parameters (web search adds ?utm_source=openai to some and not others). */
const bare = (u: string) => u.replace(/[?&]utm_[^&#]*/g, "").replace(/\?(#|$)/, "$1").replace(/\/$/, "");
