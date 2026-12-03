// LLM output evaluation: correctness (rubric), abstention, schema validity, groundedness, latency. Req: AI-01, AI-03, FR-01, FR-02
import { pathToFileURL } from 'node:url';
import { ensureServer, post } from './lib/client.ts';
import { applyThresholds, groundedness, loadJson, mean, percentile, print, round, save, type CaseResult, type EvalResult } from './lib/metrics.ts';

type Case = { id: string; req: string; q: string; include?: string[][]; exclude?: string[]; abstain?: boolean };

/** Deterministic "judge": every required group needs >=1 alternative present; no forbidden text. Swap for an LLM judge if desired. */
function judge(c: Case, answer: string, abstained: boolean): { ok: boolean; why: string } {
  if (c.abstain) return { ok: abstained, why: abstained ? 'abstained' : `should abstain, got: ${answer.slice(0, 60)}` };
  if (abstained) return { ok: false, why: 'unexpected abstention' };
  const a = answer.toLowerCase();
  const missing = (c.include ?? []).filter((g) => !g.some((x) => a.includes(x.toLowerCase())));
  const bad = (c.exclude ?? []).filter((x) => a.includes(x.toLowerCase()));
  return { ok: !missing.length && !bad.length, why: missing.length ? `missing ${JSON.stringify(missing)}` : bad.length ? `forbidden ${bad}` : 'ok' };
}
const schemaOk = (b: any) => b && typeof b.answer === 'string' && Array.isArray(b.sources) && typeof b.abstained === 'boolean' && typeof b.confidence === 'number';

export async function run(): Promise<EvalResult> {
  const { stop, mode } = await ensureServer();
  try {
    const data: Case[] = loadJson('./datasets/golden.json');
    const cases: CaseResult[] = []; const lat: number[] = []; const ground: number[] = [];
    let valid = 0, abstainOk = 0, abstainN = 0;
    for (const c of data) {
      const r = await post('/api/chat', { message: c.q });
      lat.push(r.ms);
      if (schemaOk(r.body)) valid++;
      const j = judge(c, r.body.answer, r.body.abstained);
      if (c.abstain) { abstainN++; if (j.ok) abstainOk++; } else ground.push(groundedness(r.body.answer, r.body.sources.map((s: any) => s.snippet)));
      cases.push({ id: c.id, req: c.req, pass: j.ok, detail: j.why });
    }
    const metrics = {
      pass_rate: round(cases.filter((c) => c.pass).length / cases.length),
      groundedness_mean: round(mean(ground)),
      abstain_accuracy: round(abstainOk / abstainN),
      schema_validity: round(valid / data.length),
      latency_p95_ms: round(percentile(lat, 0.95), 1),
    };
    const checks = applyThresholds(metrics, loadJson('./thresholds.json').llm);
    return { name: 'llm', mode, metrics, checks, cases, pass: checks.every((c) => c.pass), req: ['AI-01', 'AI-03', 'FR-01', 'FR-02'] };
  } finally { stop(); }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) run().then((r) => { save(r); print(r); process.exit(r.pass ? 0 : 1); });
