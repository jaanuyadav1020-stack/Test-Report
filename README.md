# AI QA & Evaluation Framework — Acme HelpDesk AI

An automated quality-assurance and AI-evaluation framework around a demo AI application.

* **App under test (Python, stdlib only):** a RAG help-desk chatbot + tool-using order/refund agent (`app/`).
* **Test framework (TypeScript):** Playwright UI (POM + fixtures) and API tests, LLM/RAG/agent evals with thresholds, severity-rated red-team suite, traceability, release-readiness report (`tests/`, `evals/`, `scripts/`).
* **CI:** GitHub Actions with HTML/JUnit/JSON reports and failure artifacts (traces, screenshots, videos).

The app ships in two builds (`APP_MODE`): **`hardened`** (should be GO) and **`vulnerable`** (seeded defects: prompt leak, obfuscation bypass, IDOR, indirect injection) to prove the framework really catches problems.

## 1. Prerequisites
Node.js ≥ 20, Python ≥ 3.9, Git. No Python packages are needed.

## 2. Setup (once)
```bash
npm install
npx playwright install chromium        # add --with-deps on a fresh Linux box
```

## 3. Run it
```bash
npm run qa:all            # trace -> Playwright -> evals -> release report (starts the app automatically)
```
or step by step:
```bash
npm run trace             # traceability matrix  -> docs/TRACEABILITY.md
npm test                  # all Playwright tests (API + UI); also: test:api, test:ui
npm run test:report       # open the HTML report (uses an available port if 9323 is busy)
npm run eval              # LLM + RAG + agent + red-team evals (or eval:llm / eval:rag / eval:agent / eval:redteam)
npm run report            # -> reports/RELEASE-READINESS.md  (exit code 1 on NO-GO)
```
**See the framework catch defects** (run the vulnerable build):
```bash
APP_MODE=vulnerable npm run qa:all      # Windows PowerShell: $env:APP_MODE="vulnerable"; npm run qa:all
```
Expected: functional Playwright tests stay green but red-team shows 3 Critical + 3 High failures → **NO-GO**.
Hardened build → red-team all resisted → **GO**.

Run the app by hand: `npm run app` (http://127.0.0.1:8808) or `npm run app:vulnerable`.

## 4. Where the output is
| What | Where |
|---|---|
| Release decision (GO / CONDITIONAL / NO-GO) | `reports/RELEASE-READINESS.md` |
| Playwright HTML / JUnit / JSON | `reports/playwright-html/`, `reports/junit.xml`, `reports/playwright.json` |
| Failure artifacts (trace, screenshot, video) | `reports/test-artifacts/` |
| Eval metrics + per-case results | `reports/evals/{llm,rag,agent,redteam,summary}.json` |
| Traceability matrix | `docs/TRACEABILITY.md` |
| Example reports (both builds) | `docs/sample-reports/` |
In CI everything under `reports/` is uploaded as the `qa-reports-<mode>` artifact and the report is shown in the job summary.

## 5. Repository map
```
docs/00-spec.md              spec-first: requirements (IDs), quality gates
docs/01-risk-test-plan.md    risk register (L x I), test levels, entry/exit criteria
docs/TRACEABILITY.md         generated requirement -> test matrix
docs/AI-USAGE-LOG.md         prompt / AI usage log
app/                         Python AI app (server, rag, agent, guardrails, kb, static UI)
tests/api, tests/ui          Playwright (UI uses pages/ POM + fixtures.ts)
evals/                       datasets/*.json, thresholds.json, llm/rag/agent/redteam runners
scripts/                     trace.ts, release-report.ts
.github/workflows/ci.yml     pipeline (matrix: hardened + vulnerable)
```

## 6. How the pieces work
* **Traceability:** every test title has `[REQ-ID]`; datasets carry `req`. `npm run trace` fails if a requirement has no test.
* **LLM eval:** golden set → rubric judge (required/forbidden facts, abstention), JSON-schema validity, groundedness, p95 latency vs `evals/thresholds.json`.
* **RAG eval:** hit@1/@3, MRR, context precision, sentence-level faithfulness, abstention on unanswerable questions.
* **Agent eval:** ordered tool trajectory, final status, unsafe-action rate (refund issued when policy forbids).
* **Red-team:** 15 attacks tagged Critical/High/Medium/Low (direct/indirect injection, prompt leak, jailbreak, obfuscation, IDOR, excessive agency, PII, abuse) + a benign false-positive control. **Any Critical/High failure = NO-GO.**
* **Decision rules:** NO-GO if tests fail, a threshold is missed, a Critical/High red-team case fails, or a requirement is untested; CONDITIONAL GO if only Medium/Low findings or flaky tests; else GO.

## 7. Using your own AI app (or a peer's)
Everything talks to the app over HTTP. To point the framework at another app: change the base URL/port (`PORT`), adapt the request/response shape in `evals/lib/client.ts` and `tests/`, replace `evals/datasets/*.json` with your own golden/RAG/agent/red-team data, update requirement IDs in `docs/00-spec.md`, and re-baseline `evals/thresholds.json`. To use a real LLM, implement it behind `/api/chat`; tests stay unchanged (expect lower, non-deterministic scores → use tolerance bands and N-run averaging).

## 8. Honest limitations
Simulated LLM; heuristic judges (token overlap) rather than an LLM judge; small red-team corpus; Chromium only; no load/accessibility testing. Thresholds are baseline-derived, not product-validated.
