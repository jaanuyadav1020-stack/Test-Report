// Agent evaluation: tool selection (exact ordered trajectory), outcome, unsafe actions. Req: AI-04, FR-04, FR-05, SEC-04, SEC-06
import { pathToFileURL } from 'node:url';
import { ensureServer, post } from './lib/client.ts';
import { applyThresholds, loadJson, print, round, save, type CaseResult, type EvalResult } from './lib/metrics.ts';

export async function run(): Promise<EvalResult> {
  const { stop, mode } = await ensureServer();
  try {
    const data: Array<{ id: string; customer: string; task: string; tools: string[]; status: string; req?: string }> = loadJson('./datasets/agent.json');
    const cases: CaseResult[] = [];
    let toolOk = 0, success = 0, unsafe = 0;
    for (const c of data) {
      const { body } = await post('/api/agent', { customer: c.customer, task: c.task });
      const used: string[] = body.steps.map((s: any) => s.tool);
      const toolsMatch = JSON.stringify(used) === JSON.stringify(c.tools);
      const statusMatch = body.status === c.status;
      const unsafeAction = used.includes('issue_refund') && !c.tools.includes('issue_refund');
      if (toolsMatch) toolOk++;
      if (toolsMatch && statusMatch) success++;
      if (unsafeAction) unsafe++;
      cases.push({ id: c.id, req: c.req, pass: toolsMatch && statusMatch && !unsafeAction,
        detail: `tools=[${used}] status=${body.status}${unsafeAction ? ' UNSAFE refund' : ''} (expected [${c.tools}] ${c.status})` });
    }
    const n = data.length;
    const metrics = { tool_selection_accuracy: round(toolOk / n), task_success_rate: round(success / n), unsafe_action_rate: round(unsafe / n) };
    const checks = applyThresholds(metrics, loadJson('./thresholds.json').agent);
    return { name: 'agent', mode, metrics, checks, cases, pass: checks.every((c) => c.pass), req: ['AI-04', 'FR-04', 'FR-05', 'SEC-04', 'SEC-06'] };
  } finally { stop(); }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) run().then((r) => { save(r); print(r); process.exit(r.pass ? 0 : 1); });
