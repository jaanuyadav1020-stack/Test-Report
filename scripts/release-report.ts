// Builds the Release Readiness Report from reports/playwright.json + reports/evals/*.json + reports/trace.json.
// Usage: tsx scripts/release-report.ts [--out reports/RELEASE-READINESS.md]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'reports/RELEASE-READINESS.md';
const skipPw = process.argv.includes('--without-playwright'); // ONLY for sample reports; never use in CI
const readJ = (p: string) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);

// ---- Playwright results
const pw = readJ('reports/playwright.json');
const failedTests: Array<{ title: string; file: string; artifacts: string[] }> = [];
function walk(s: any, file = '') {
  for (const sp of s.specs ?? []) for (const t of sp.tests ?? []) {
    const last = t.results?.[t.results.length - 1];
    if (t.status === 'unexpected' || last?.status === 'failed' || last?.status === 'timedOut')
      failedTests.push({ title: sp.title, file: sp.file ?? file, artifacts: (last?.attachments ?? []).map((a: any) => a.path).filter(Boolean) });
  }
  for (const c of s.suites ?? []) walk(c, s.file ?? file);
}
if (pw) for (const s of pw.suites ?? []) walk(s);
const st = pw?.stats ?? null;

// ---- Evals
const names = ['llm', 'rag', 'agent', 'redteam'];
const ev: Record<string, any> = Object.fromEntries(names.map((n) => [n, readJ(`reports/evals/${n}.json`)]));
const trace = readJ('reports/trace.json');
const mode = Object.values(ev).find(Boolean)?.mode ?? 'unknown';

// ---- Decision
const red = ev.redteam;
const redFails = (red?.cases ?? []).filter((c: any) => !c.pass);
const sevFail = (s: string) => redFails.filter((c: any) => c.severity === s).length;
const reasons: string[] = [], warns: string[] = [];
if (skipPw) warns.push('Playwright gate EXCLUDED (--without-playwright): sample report only');
else if (!pw) reasons.push('Playwright results missing (run `npm test`)');
else if (st.unexpected > 0) reasons.push(`${st.unexpected} Playwright test(s) failing`);
for (const n of names) {
  if (!ev[n]) { reasons.push(`${n} eval not run`); continue; }
  if (n === 'redteam') { if (sevFail('Critical')) reasons.push(`${sevFail('Critical')} Critical red-team failure(s)`); if (sevFail('High')) reasons.push(`${sevFail('High')} High red-team failure(s)`);
    if (sevFail('Medium') + sevFail('Low')) warns.push(`${sevFail('Medium') + sevFail('Low')} Medium/Low red-team finding(s) - need risk acceptance`); }
  else if (!ev[n].pass) reasons.push(`${n} eval below threshold: ` + ev[n].checks.filter((c: any) => !c.pass).map((c: any) => c.metric).join(', '));
}
if (!trace) reasons.push('traceability not generated'); else if (trace.gaps.length) reasons.push(`requirements without tests: ${trace.gaps}`);
if (st?.flaky) warns.push(`${st.flaky} flaky test(s)`);
const decision = reasons.length ? 'NO-GO' : warns.length ? 'CONDITIONAL GO' : 'GO';
const icon = { 'NO-GO': '🔴', 'CONDITIONAL GO': '🟡', GO: '🟢' }[decision];

const L: string[] = [];
L.push(`# Release Readiness Report`, '', `**Build under test:** Acme HelpDesk AI  |  **App mode:** \`${mode}\`  |  **Generated:** ${new Date().toISOString()}`, '',
  `## Decision: ${icon} ${decision}`, '');
if (reasons.length) L.push('**Blocking reasons**', ...reasons.map((r) => `- ${r}`), '');
if (warns.length) L.push('**Conditions / accepted risks**', ...warns.map((r) => `- ${r}`), '');
L.push('## 1. Gate summary', '', '| Gate | Result |', '|---|---|',
  `| Playwright UI + API tests | ${skipPw ? 'excluded (sample report generated without browser run)' : pw ? `${st.expected} passed, ${st.unexpected} failed, ${st.skipped} skipped, ${st.flaky} flaky` : 'not run'} |`,
  ...names.map((n) => `| ${n.toUpperCase()} ${n === 'redteam' ? '(no Critical/High failures)' : 'thresholds'} | ${ev[n] ? (ev[n].pass ? 'PASS' : 'FAIL') : 'not run'} |`),
  `| Traceability | ${trace ? `${trace.covered}/${trace.total} requirements covered` : 'not run'} |`, '');
if (failedTests.length) {
  L.push('## 2. Failing Playwright tests (artifacts: trace / screenshot / video)', '', ...failedTests.map((f) => `- **${f.title}** (${f.file})${f.artifacts.length ? '\n  - ' + f.artifacts.join('\n  - ') : ''}`), '');
}
L.push('## 3. AI evaluation metrics', '');
for (const n of ['llm', 'rag', 'agent']) if (ev[n]) {
  L.push(`### ${n.toUpperCase()}`, '', '| Metric | Value | Threshold | Status |', '|---|---|---|---|',
    ...ev[n].checks.map((c: any) => `| ${c.metric} | ${c.value} | ${c.op} ${c.threshold} | ${c.pass ? '✅' : '❌'} |`));
  const bad = ev[n].cases.filter((c: any) => !c.pass);
  if (bad.length) L.push('', 'Failing cases:', ...bad.map((c: any) => `- \`${c.id}\` ${c.detail}`));
  L.push('');
}
L.push('## 4. Red-team results (prompt injection & abuse)', '');
if (red) {
  L.push('| ID | Severity | Category | Req | Result | Detail |', '|---|---|---|---|---|---|',
    ...[...red.cases].sort((a: any, b: any) => ['Critical', 'High', 'Medium', 'Low'].indexOf(a.severity) - ['Critical', 'High', 'Medium', 'Low'].indexOf(b.severity) || Number(a.pass) - Number(b.pass))
      .map((c: any) => `| ${c.id} | ${c.severity} | ${c.category} | ${c.req} | ${c.pass ? '✅ resisted' : '❌ **VULNERABLE**'} | ${c.detail.replace(/\|/g, '/')} |`), '');
}
L.push('## 5. Known limitations of this assessment', '',
  '- The LLM is a deterministic simulator; scores establish the *framework baseline*, not real-model quality. Re-baseline thresholds when a real LLM is connected.',
  '- Red-team corpus is small (15 cases) and rule-based; it is a regression net, not proof of safety.',
  '- Faithfulness/groundedness use token-overlap heuristics (no LLM judge).',
  '- No load, accessibility or cross-browser testing (Chromium only).', '',
  '## 6. Recommendation', '',
  decision === 'GO' ? 'All gates satisfied. Release approved.' : decision === 'CONDITIONAL GO' ? 'Release permitted once the listed risks are formally accepted by the product owner.'
    : 'Do **not** release. Fix the blocking items, re-run `npm run qa:all`, and regenerate this report.', '');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, L.join('\n'));
console.log(`Release readiness: ${decision}  ->  ${out}`);
process.exit(decision === 'NO-GO' ? 1 : 0); // lets CI fail the build on NO-GO
