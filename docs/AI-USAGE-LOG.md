# AI Usage Log

**Tool:** Claude (Anthropic) via chat, used as the approved AI assistant. **Policy followed:** AI drafts, human verifies; nothing is accepted without a run/check; every accepted change is committed.
> ⚠️ Replace/extend this with *your own* entries as you modify the project (Cursor/OpenCode prompts included). A log of someone else's session is not your evidence.

| # | Step (commit) | Prompt (summary) | AI output used | Verification performed | Human edit / decision |
|---|---|---|---|---|---|
| 1 | Spec + risk plan | "Build QA + AI eval framework for an AI app; TypeScript tests, Python app; spec-first" | Requirement IDs, quality gates, risk register skeleton | Reviewed that every risk maps to a requirement + test level | Chose 20 requirements; set Critical/High gate rule |
| 2 | Python app | "Demo AI: RAG chatbot + agent, with seeded vulnerabilities and a hardened mode" | `app/*.py` | Ran both modes with curl; confirmed leak/IDOR/bypass reproduce only in `vulnerable` | Kept stdlib-only so no installs; canary secret design |
| 3 | Playwright suites | "POM + fixtures UI tests, API tests, req-ID tags" | `tests/**` | Mirrored all assertions in Python Playwright against both builds (TS runner unavailable offline in generation sandbox) | **TODO (you): run `npm test` and confirm green** |
| 4 | Evals | "LLM/RAG/agent evals with thresholds + red-team with severity" | `evals/**` | Ran with Node 22 against both builds. First run failed: `loadJson` path bug (fixed). RAG eval then exposed real retrieval defect DEF-001 | Accepted thresholds as baseline-derived |
| 5 | Fix DEF-001 | "Fix retrieval for 'approve'/'guarantee' queries" | Stemmer + synonym map in `rag.py` | RAG eval hit@3 0.83 → 1.0; LLM/agent/red-team still pass | Noted synonym map is a stop-gap, not semantic search |
| 6 | Reports + CI | "Traceability, release-readiness report, GitHub Actions" | `scripts/*`, `ci.yml` | Ran trace (20/20) and generated sample reports for both builds | `--without-playwright` flag restricted to samples; documented |
| 7 | README | "Explain how to run and read output" | `README.md` | Commands cross-checked against package.json scripts | — |

## Known AI-assistance caveats
* Generation sandbox had no network: `npm install`, TypeScript type-check (`npm run typecheck`) and the TS Playwright run were **not executed there**. Run them locally/CI first.
* The AI initially wrote a wrong file path in `loadJson`; caught by running the evals, not by inspection.

## Template for new entries
`| n | step/commit | exact prompt | what you accepted | how you verified | what you changed |`
