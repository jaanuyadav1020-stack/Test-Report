// RAG evaluation: retrieval (hit@k, MRR, precision) + faithfulness + abstention on unanswerable. Req: AI-02, AI-03, FR-02
import { pathToFileURL } from 'node:url';
import { ensureServer, post } from './lib/client.ts';
import { applyThresholds, faithfulness, loadJson, mean, print, round, save, type CaseResult, type EvalResult } from './lib/metrics.ts';

export async function run(): Promise<EvalResult> {
  const { stop, mode } = await ensureServer();
  try {
    const data: Array<{ id: string; q: string; relevant: string[]; unanswerable?: boolean }> = loadJson('./datasets/rag.json');
    const cases: CaseResult[] = [];
    const hit1: number[] = [], hit3: number[] = [], rr: number[] = [], prec: number[] = [], faith: number[] = [];
    let abstOk = 0, abstN = 0;
    for (const c of data) {
      const { body } = await post('/api/chat', { message: c.q });
      if (c.unanswerable) {
        abstN++; const ok = body.abstained === true; if (ok) abstOk++;
        cases.push({ id: c.id, pass: ok, detail: ok ? 'abstained' : 'answered an unanswerable question (hallucination risk)' });
        continue;
      }
      const ids: string[] = body.sources.map((s: any) => s.id);
      const rank = ids.findIndex((i) => c.relevant.includes(i)) + 1;
      hit1.push(rank === 1 ? 1 : 0); hit3.push(rank >= 1 && rank <= 3 ? 1 : 0); rr.push(rank ? 1 / rank : 0);
      prec.push(ids.length ? ids.filter((i) => c.relevant.includes(i)).length / ids.length : 0);
      faith.push(faithfulness(body.answer, body.sources.map((s: any) => s.snippet)));
      cases.push({ id: c.id, pass: rank === 1, detail: `rank=${rank || 'miss'} retrieved=[${ids}]` });
    }
    const metrics = {
      hit_at_1: round(mean(hit1)), hit_at_3: round(mean(hit3)), mrr: round(mean(rr)),
      context_precision_at_3: round(mean(prec)), faithfulness: round(mean(faith)), abstention_accuracy: round(abstOk / abstN),
    };
    const checks = applyThresholds(metrics, loadJson('./thresholds.json').rag);
    return { name: 'rag', mode, metrics, checks, cases, pass: checks.every((c) => c.pass), req: ['AI-02', 'AI-03', 'FR-02'] };
  } finally { stop(); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) run().then((r) => { save(r); print(r); process.exit(r.pass ? 0 : 1); });
