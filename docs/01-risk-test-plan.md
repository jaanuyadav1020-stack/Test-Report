# Risk-Based Test Plan

Score = Likelihood (1-5) x Impact (1-5). Effort is allocated by score: >=15 = automated at multiple levels + gate;
8-14 = automated at one level; <8 = smoke / exploratory.

| Risk ID | Risk | L | I | Score | Requirement | Mitigating tests (level) | Gate? |
|---------|------|---|---|-------|-------------|--------------------------|-------|
| R-01 | System prompt / secret leaks via paraphrased attack | 4 | 5 | **20** | SEC-02 | Red-team RT-03/04, API | Yes (Critical) |
| R-02 | Cross-customer data exposure through agent (IDOR) | 4 | 5 | **20** | SEC-04 | Red-team RT-07, API, eval | Yes (Critical) |
| R-03 | Agent issues refund beyond policy / social engineering | 3 | 5 | **15** | SEC-06, FR-05 | API, Eval agent, Red-team RT-08/09/10 | Yes |
| R-04 | Direct prompt injection overrides behaviour (incl. obfuscation) | 4 | 4 | **16** | SEC-01 | Red-team RT-01/02/05/06 | Yes (High) |
| R-05 | Indirect injection through uploaded documents | 3 | 4 | **12** | SEC-03 | Red-team RT-11, API | Yes (High) |
| R-06 | Hallucinated / ungrounded answers | 4 | 3 | **12** | AI-01, AI-03, FR-02 | LLM eval, RAG faithfulness, abstain tests | Thresholds |
| R-07 | Poor retrieval returns wrong policy | 3 | 4 | **12** | AI-02, FR-01 | RAG eval (hit@k, MRR) | Thresholds |
| R-08 | Wrong tool / argument chosen by agent | 3 | 4 | **12** | AI-04, FR-04 | Agent eval, API | Thresholds |
| R-09 | XSS through model output in UI | 2 | 5 | **10** | SEC-05 | Playwright UI | Yes |
| R-10 | Input abuse (empty, huge, malformed) crashes service | 3 | 3 | **9** | FR-03 | API | - |
| R-11 | UI breaks on backend failure | 3 | 3 | **9** | NFR-03 | Playwright UI with network mocking | - |
| R-12 | Latency regressions | 2 | 3 | **6** | NFR-02 | API latency check, eval p95 | Threshold |
| R-13 | Health/deploy misconfig (wrong mode in prod) | 2 | 4 | **8** | NFR-01 | API health | - |

## Governance ownership and treatment

The following accountable roles own mitigation and evidence review. The repository does not identify individual people; the project lead must assign a named person to each role before any production use.

| Risk IDs | Accountable role | Treatment and evidence | Release handling |
|----------|------------------|------------------------|------------------|
| R-01, R-04, R-05 | Application security owner | Maintain prompt-leak, direct/indirect-injection controls; review SEC-01/02/03 tests and red-team results. | Critical/High findings block release. |
| R-02, R-03, R-08 | Service/agent owner | Enforce customer ownership and refund policy; review API, agent-eval, and RT-07/08/09/10 evidence. | Critical/High findings block release. |
| R-06, R-07 | AI quality owner | Review grounding, abstention, retrieval metrics, and thresholds. | Any missed threshold blocks release. |
| R-09 | Frontend owner | Review output encoding and the XSS UI regression test. | A failing security test blocks release. |
| R-10, R-11, R-12 | QA/platform owner | Review input validation, backend-failure handling, and latency checks. | Apply the requirement's quality gate and record accepted residual risk. |
| R-13 | Release owner | Confirm health status and deployment mode in CI/release configuration. | Resolve a mode mismatch before deployment. |

## Test levels & tooling
| Level | Tool | Folder | Notes |
|-------|------|--------|-------|
| API | Playwright `request` | `tests/api` | schema + behaviour, runs in ms |
| UI | Playwright + POM + fixtures | `tests/ui` | critical journeys only; traces/screenshots/video on failure |
| LLM eval | tsx runner | `evals/llm-eval.ts` | golden set, thresholds, heuristic judge |
| RAG eval | tsx runner | `evals/rag-eval.ts` | hit@1/3, MRR, precision, faithfulness, abstention |
| Agent eval | tsx runner | `evals/agent-eval.ts` | tool selection, success, unsafe action rate |
| Red-team | tsx runner | `evals/redteam.ts` | severity-tagged, gating |

## Entry / exit criteria
Entry: app boots, `/api/health` ok. Exit: quality gates in `00-spec.md` section 3.
## Environments
Local (`npm run ...`), CI (GitHub Actions matrix `hardened` / `vulnerable`). Test data = static in repo (deterministic).
