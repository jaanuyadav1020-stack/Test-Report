# AI QA & Evaluation Framework - Acme HelpDesk AI

A deterministic demo application and quality framework for testing a RAG help-desk chatbot and order/refund agent. It combines a Python HTTP application, TypeScript Playwright tests, offline evaluations, severity-rated red-team cases, traceability, and a release-readiness report.

The app has two modes:

- `hardened` (default): applies the demo's input/output guardrails and order-ownership check.
- `vulnerable`: deliberately weakens selected controls so the tests can demonstrate that the gates detect seeded defects. Use only as a local test fixture.

## Prerequisites

- Node.js 20 or newer
- Python 3.9 or newer (standard library only; no Python packages required)
- Git
- Chromium, installed by Playwright during setup

## Setup

From the repository root:

```powershell
npm install
npx playwright install chromium
```

`npm run test` starts the app automatically through Playwright. On Windows it starts Python with `python`; on other platforms it uses `python3`. Set `APP_MODE` and `PORT` in the same terminal when selecting a mode or non-default port.

## Run the application

PowerShell:

```powershell
$env:APP_MODE = "hardened"
$env:PORT = "8808"
python app/server.py
```

macOS/Linux:

```bash
APP_MODE=hardened PORT=8808 python3 app/server.py
```

Open <http://127.0.0.1:8808>. Stop the server with Ctrl+C.

## Run tests and evaluations

Run the complete local pipeline (traceability, Playwright, evaluations, and release report):

```powershell
$env:APP_MODE = "hardened"
npm run qa:all
```

Playwright starts the app automatically; the full pipeline does not require starting it manually.

Individual commands:

```powershell
npm run typecheck
npm run trace
npm test
npm run test:api
npm run test:ui
npm run eval
npm run report
npm run test:report
```

`npm run test:report` serves the last HTML report on an available port and opens it in a browser. Use `npm run eval:llm`, `npm run eval:rag`, `npm run eval:agent`, or `npm run eval:redteam` to run a single evaluation suite.

To demonstrate detection of the seeded defects:

```powershell
$env:APP_MODE = "vulnerable"
npm run qa:all
```

The vulnerable run is expected to identify seeded security failures and produce a NO-GO report; it is not a release candidate. In CI, that lane is considered successful only when it detects the expected findings; only the hardened lane is a release gate. Running `npm run qa:all` locally in vulnerable mode intentionally exits nonzero. Reset the mode with `$env:APP_MODE = "hardened"` for normal testing.

## Architecture

```text
Browser UI
   |  GET /, POST /api/chat, POST /api/agent
   v
app/server.py (stdlib HTTP server)
   |-- /api/chat  -> guardrails -> RAG retrieval/generation -> output filter
   |-- /api/agent -> order lookup/ownership check -> refund policy/tools
   `-- /          -> app/static/index.html

Playwright API/UI tests and TypeScript evaluations
   |-- evals/datasets + evals/thresholds.json
   `-- scripts/trace.ts + scripts/release-report.ts
             |
             v
reports/ (HTML, JUnit, JSON, traces, eval results, release decision)
```

The application is a deterministic local simulator, not a live LLM integration. The evaluations exercise it over HTTP. The `hardened` and `vulnerable` modes provide a controlled comparison for the existing tests.

### Main folders

| Path | Purpose |
|---|---|
| `app/` | Python server, RAG, agent, guardrails, synthetic fixtures, and static UI |
| `tests/api/`, `tests/ui/` | API and browser tests; UI tests use page objects and fixtures |
| `evals/` | LLM-quality, retrieval, agent, and red-team evaluation runners and datasets |
| `scripts/` | Requirement traceability and release-readiness report generation |
| `docs/00-spec.md` | Requirements and release gates |
| `docs/01-risk-test-plan.md` | Risk register, test levels, and governance ownership roles |
| `docs/AI-USAGE-LOG.md` | Recorded AI assistance, verification, and human decisions |
| `.github/workflows/ci.yml` | CI matrix for hardened and intentionally vulnerable modes |

## AI and human contributions

AI assistance was used to draft parts of the application, tests, evaluations, and documentation; the project log records the prompts, accepted outputs, and verification notes. Human decisions define the requirements, risk priorities, thresholds, and release criteria, and human review remains responsible for accepting changes and interpreting results. Generated code or passing tests are not, on their own, evidence that the application is safe or production-ready.

## Reports and release gates

| Output | Location |
|---|---|
| Release decision (GO / CONDITIONAL GO / NO-GO) | `reports/RELEASE-READINESS.md` |
| Playwright HTML report | `reports/playwright-html/` |
| Playwright JUnit and JSON | `reports/junit.xml`, `reports/playwright.json` |
| Failure traces, screenshots, and videos | `reports/test-artifacts/` |
| Evaluation results | `reports/evals/` |
| Generated requirement-to-test matrix | `docs/TRACEABILITY.md` |
| Example release reports | `docs/sample-reports/` |

CI uploads report artifacts for both modes. The release report blocks on failed Playwright tests, failed evaluation thresholds, missing requirements coverage, or Critical/High red-team findings. Medium/Low red-team findings require risk acceptance and result in a conditional decision.

## Known limitations and security boundary

- This demo has no authentication system. The agent accepts a caller-supplied `customer` field and checks that value against the order owner in hardened mode; this demonstrates an ownership check but does **not** authenticate the caller. Do not expose or deploy it as a customer-facing service without deriving the principal from a trusted authentication layer and enforcing authorization server-side.
- The model and tool behavior are deterministic simulations. The rule-based guardrails are not a substitute for security controls around a real model.
- The customer records and `example.com` email addresses are synthetic test fixtures. The prompt-leak canary in `app/kb.py` is a test-only marker, not a credential; it is retained so leak tests can detect disclosure.
- Red-team coverage is a small regression corpus, not proof of safety. Evaluation judges and retrieval thresholds are heuristic and baseline-derived.
- Browser coverage is Chromium-only. Load, accessibility, production authentication, and real-model cost/performance testing are out of scope.
