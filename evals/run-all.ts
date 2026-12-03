// Runs all four eval suites against ONE app instance, writes reports/evals/*.json + summary.json; exit 1 if any gate fails.
import { writeFileSync, mkdirSync } from 'node:fs';
import { ensureServer } from './lib/client.ts';
import { print, save } from './lib/metrics.ts';
import { run as llm } from './llm-eval.ts';
import { run as rag } from './rag-eval.ts';
import { run as agent } from './agent-eval.ts';
import { run as red } from './redteam.ts';

const { stop, mode } = await ensureServer();          // keeps the server alive across suites
const results = [];
for (const r of [llm, rag, agent, red]) { const res = await r(); save(res); print(res); results.push(res); }
stop();
mkdirSync('reports/evals', { recursive: true });
writeFileSync('reports/evals/summary.json', JSON.stringify({ mode, pass: results.every((r) => r.pass), suites: results.map((r) => ({ name: r.name, pass: r.pass })) }, null, 2));
console.log(`\nEVAL SUMMARY (${mode}):`, results.map((r) => `${r.name}=${r.pass ? 'PASS' : 'FAIL'}`).join('  '));
process.exit(results.every((r) => r.pass) ? 0 : 1);
