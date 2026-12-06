import { z } from "zod";

/**
 * The case packet: everything the interview is allowed to know, fixed once validated.
 * Exhibits hold the numbers. The solution never states a number on its own: each step is a formula over named
 * exhibit cells (variables) and earlier steps, so code can recompute it and catch a case whose math doesn't add up.
 */

const id = z.string();

export const exhibitSchema = z.object({
  id: z.string().describe('"E1", "E2", ...'),
  title: z.string().describe('Short table title, e.g. "Revenue by year"'),
  topics: z.array(z.string()).describe('Lowercase words a candidate might use to ask for this, e.g. ["revenue", "price", "volume", "sales"]'),
  unit: z.string().describe('Unit of every cell, e.g. "$ millions", "$ per cup", "thousand cups". Use one unit per exhibit.'),
  columns: z.array(z.string()).describe('Column headers, e.g. ["2024", "2025"]'),
  rows: z.array(z.object({ label: z.string(), values: z.array(z.number()).describe("One number per column, in the exhibit's unit") })),
});

export const variableSchema = z.object({
  name: id.describe('snake_case name used in formulas, e.g. "price_2025"'),
  exhibit: z.string().describe("Exhibit id"),
  row: z.string().describe("Row label, exactly as in the exhibit"),
  column: z.string().describe("Column header, exactly as in the exhibit"),
});

export const stepSchema = z.object({
  name: id.describe('snake_case name, usable by later steps, e.g. "revenue_2025"'),
  label: z.string().describe('What this step works out, e.g. "2025 revenue"'),
  formula: z.string().describe("Arithmetic over variable names, earlier step names and plain numbers: + - * / ( ). No units or commas."),
  value: z.number().describe("The result of the formula"),
  unit: z.string(),
});

export const caseSchema = z.object({
  title: z.string().describe("Short case title"),
  company: z.string().describe("Fictional company name"),
  industry: z.string(),
  situation: z.string().describe("What the interviewer reads to open the case: 3-5 sentences, the client's situation. Gives no numbers that are only in exhibits, and never the answer."),
  question: z.string().describe("The client's question, one sentence"),
  exhibits: z.array(exhibitSchema).describe("Two or three exhibits holding every number the solution needs"),
  variables: z.array(variableSchema).describe("Every exhibit cell the solution uses"),
  solution: z.object({
    steps: z.array(stepSchema).describe("Three to six steps from the exhibit numbers to the key finding"),
    finding: z.string().describe("The key finding in one or two sentences, e.g. which cost drove the profit drop"),
    recommendation: z.string().describe("What a strong candidate would recommend, two or three sentences"),
  }),
  hints: z.array(z.object({ id: z.string().describe('"H1", "H2", ...'), text: z.string() })).describe("Two to four hints, from gentle nudge to strong pointer, none giving the answer"),
  realWorld: z
    .array(z.object({ fact: z.string(), url: z.string() }))
    .describe("Real-world context the case draws on, each from a research source URL. Empty if there was no research. Never put case numbers here."),
});

export type CasePacket = z.infer<typeof caseSchema>;
export type Exhibit = z.infer<typeof exhibitSchema>;

export const INDUSTRIES = [
  "Coffee chain",
  "Regional airline",
  "Fitness studio",
  "Grocery store",
  "Streaming service",
  "Boutique hotel",
  "Car wash",
  "Craft brewery",
  "Food delivery",
  "Bike rental",
];

/** Value of one exhibit cell, or undefined. */
export function cell(packet: Pick<CasePacket, "exhibits">, exhibit: string, row: string, column: string): number | undefined {
  const e = packet.exhibits.find((x) => x.id === exhibit);
  const r = e?.rows.find((x) => x.label === row);
  const c = e?.columns.indexOf(column) ?? -1;
  return r && c >= 0 ? r.values[c] : undefined;
}
