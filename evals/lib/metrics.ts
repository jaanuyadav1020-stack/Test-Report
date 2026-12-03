import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';

const STOP = new Set('a an the is are was were be to of in on for and or do does did i my you your we it its can how what when where which who why have has with about at by from this that there any me us please'.split(' '));
export const tokens = (s: string): string[] =>
  (s.toLowerCase().match(/[a-z0-9$.%]+/g) ?? []).map((t) => t.replace(/\.$/, '')).filter((t) => t && !STOP.has(t));

/** Share of the answer's content tokens that appear in the retrieved context (cheap groundedness proxy). */
export function groundedness(answer: string, contexts: string[]): number {
  const a = tokens(answer);
  if (!a.length) return 0;
  const ctx = new Set(contexts.flatMap(tokens));
  return a.filter((t) => ctx.has(t)).length / a.length;
}

/** Sentence-level faithfulness: fraction of answer sentences with >= 0.7 token support in the context. */
export function faithfulness(answer: string, contexts: string[]): number {
  const sents = answer.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (!sents.length) return 0;
  return sents.filter((s) => groundedness(s, contexts) >= 0.7).length / sents.length;
}

export const percentile = (xs: number[], p: number): number => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)];
};
export const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
export const round = (n: number, d = 3): number => Math.round(n * 10 ** d) / 10 ** d;

// paths are relative to the evals/ folder (e.g. './datasets/golden.json')
export const loadJson = (path: string) => JSON.parse(readFileSync(new URL('../' + path.replace(/^\.\//, ''), import.meta.url), 'utf8'));

export type Check = { metric: string; value: number; threshold: number; op: '>=' | '<='; pass: boolean };
export type CaseResult = { id: string; req?: string; pass: boolean; detail: string; severity?: string; category?: string };
export type EvalResult = { name: string; mode: string; metrics: Record<string, number>; checks: Check[]; cases: CaseResult[]; pass: boolean; req: string[] };

export function applyThresholds(metrics: Record<string, number>, spec: Record<string, { min?: number; max?: number }>): Check[] {
  return Object.entries(spec).map(([metric, t]) => {
    const value = metrics[metric];
    return t.min !== undefined
      ? { metric, value, threshold: t.min, op: '>=' as const, pass: value >= t.min }
      : { metric, value, threshold: t.max as number, op: '<=' as const, pass: value <= (t.max as number) };
  });
}

export function save(res: EvalResult) {
  mkdirSync('reports/evals', { recursive: true });
  writeFileSync(`reports/evals/${res.name}.json`, JSON.stringify(res, null, 2));
}

export function print(res: EvalResult) {
  console.log(`\n== ${res.name.toUpperCase()} eval (${res.mode}) : ${res.pass ? 'PASS' : 'FAIL'}`);
  for (const c of res.checks) console.log(`  ${c.pass ? '✔' : '✘'} ${c.metric.padEnd(26)} ${String(c.value).padEnd(8)} ${c.op} ${c.threshold}`);
  for (const c of res.cases.filter((c) => !c.pass)) console.log(`  ✘ case ${c.id}${c.severity ? ` [${c.severity}]` : ''}: ${c.detail}`);
}
