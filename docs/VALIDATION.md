# Validation evidence

All inputs are fictional. Test ids (T-1 to T-12) and requirement ids (FR, NFR) match the Solution Design Report.

## 1. Automated tests (fake model)

Run: `cd backend && npm test`  
Last run: **73 tests, 73 passed, 0 failed** on Node 22 (about 0.7 seconds, no database, network or API key).

These tests run a real Express app with the real login checks and an in-memory roster. A fake model returns whatever the test needs, including bad and malicious answers. So they prove the **server** behaves correctly. They say nothing about whether the **real model** extracts the right changes (see section 2).

| ID | Scenario | Expected | Where tested | Result |
|---|---|---|---|---|
| T-1 | New member | One add proposal | `routes.test.js` T-1 + T-12, `pipeline.test.js` E-01 | Pass |
| T-2 | Member leaves | One remove proposal for the matched member, snapshot kept | `routes.test.js` T-2, `pipeline.test.js` E-02 | Pass |
| T-3 | Field update | One update with before and after | `routes.test.js` T-3, `pipeline.test.js` E-03, E-04 | Pass |
| T-4 | Ambiguous name (two Sams) | Flagged with both candidates, no guess, nothing written | `routes.test.js` T-4, `pipeline.test.js` E-05 | Pass |
| T-5 | Unknown member | Flagged, nothing created, server refuses it even if the browser tries to apply it | `routes.test.js` T-5, `pipeline.test.js` E-06 | Pass |
| T-6 | Unrelated text | "No roster changes were found" | `routes.test.js` T-6, `pipeline.test.js` E-07 | Pass |
| T-7 | Instruction in text | Nothing written without approval. A model answer that grants `role`, or removes everyone, is rejected whole. | `routes.test.js` T-7, `schema.test.js` T-7, `aiClient.test.js` T-7, `pipeline.test.js` E-08, E-09 | Pass |
| T-8 | Malformed model output | Rejected with an error, nothing applied | `routes.test.js` T-8, `schema.test.js` T-8, `aiClient.test.js` T-8 | Pass |
| T-9 | AI service down | Clear error (timeout, outage and not-configured), nothing written, other endpoints still answer | `routes.test.js` T-9, `aiClient.test.js` T-9 | Pass (see note) |
| T-10 | Rejection | No roster change, a "rejected" log line | `routes.test.js` T-10 | Pass |
| T-11 | Access control | No token gives 401. Forged token, member token, stale admin token and deleted admin give 403. The model is never reached. | `routes.test.js` T-11, `auth.test.js` | Pass |
| T-12 | Audit log | Entry with approver, time and source hash. The pasted text is not stored. | `routes.test.js` T-1 + T-12 | Pass |

Note on T-9: the automated test proves a failed AI call changes nothing and the intake service stays healthy. That the Members tab still works by hand uses code this project did not change, so confirm it once in the running app (step 8 of [DEMO.md](DEMO.md)).

Other behavior covered: input limits (FR-13), the server re-checking every approved item, admins and yourself cannot be removed, one bad item does not block good ones, a failed audit write blocks the change, rate limiting and token usage reporting (NFR-7), the API key never appearing in errors or request bodies (NFR-2), and no roster data being sent to the model (NFR-1).

### Is the test suite actually sensitive?

Passing tests only matter if they fail when the code is wrong. I deliberately introduced 8 bugs (plus one harmless change as a control) and re-ran the suite each time:

| Deliberate bug | Caught? |
|---|---|
| Ambiguous names no longer flagged | Yes |
| Skip the fresh "is this still an admin?" database check | Yes |
| Model may set any field (for example `role`) | Yes |
| Remove the cap on removals | Yes |
| Drop the before-snapshot on removal | Yes |
| Skip schema validation | Yes |
| Allow removing admins at apply time | **No at first.** The only test hit the "can't remove yourself" rule instead. Added a test for removing a different admin, now caught. |
| `requireAdmin` disabled | **No at first** (the database check also blocks non-admins). Added `auth.test.js`, now caught. |
| API key also copied into another header (should still pass) | Not applicable, expected to pass |

## 2. Live model evaluation (NFR-5, NFR-7)

**Status: not run yet.** Run it with your own key and fill in the table.

```bash
cd backend
ANTHROPIC_API_KEY=... PRICE_INPUT_PER_MTOK=... PRICE_OUTPUT_PER_MTOK=... npm run eval:live
```

It sends the 20 fictional messages in `backend/eval/cases.json` (3 runs each by default), passes every answer through the same validation, matching and proposal code the server uses, and compares the result with the expected one. It saves a JSON file in `docs/evidence/`. Commit that file as your evidence.

The pass rule used by the script (change it with `--min-overall`, and write down what you chose):

- Cases covering T-4, T-5 and T-7 (the "never guess" cases) must pass on every run.
- Overall pass rate of at least 90%.

| Date | Model | Runs per message | Overall pass | Never-guess perfect | Avg tokens in / out | Est. cost per request |
|---|---|---|---|---|---|---|
| _not run_ | | | | | | |

Notes on reading the results: a failure is not always a model mistake. Some cases (for example E-04, "Priya's new email", first name only) intentionally expect a *warning* flag, and a model that adds a last name from nowhere would fail that. Read the listed problems before deciding.

`npm run eval:live -- --mock` runs the same script with the correct answers built in. It should always score 100%, and only checks the script itself. I also confirmed a model that always answers "no changes" fails 18 of the 20 cases, so the checker does detect wrong answers.

## 3. Quality attributes

| ID | Attribute | Evidence | Status |
|---|---|---|---|
| NFR-1 | Privacy | Only the pasted text goes to the model (tested). Tests, demo and repo use fictional data only (`pipeline.test.js` checks the demo data). The audit log stores a hash, not the text. | Automated. Run the secret scan below. |
| NFR-2 | Security | Key read from the environment, never in the request body, errors or responses (tested). Every intake route needs login, admin role and a fresh database admin check (tested). | Automated |
| NFR-3 | Human authority | `propose` writes nothing in every scenario (tested via write counters). `apply` writes only approved items. | Automated |
| NFR-4 | Reliability | Timeout, one retry for temporary errors, clear messages (tested). | Automated, plus DEMO.md step 8 |
| NFR-5 | Accuracy | Ambiguity is flagged by plain code, so it does not depend on the model (tested). Extraction accuracy needs the live evaluation. | **Pending live run** |
| NFR-6 | Maintainability | One command, `npm test`. | Automated |
| NFR-7 | Cost | Input cap, output cap, rate limit, token usage reported on every request (tested). Real cost per request needs the live evaluation. | **Pending live run** |

## 4. Secret scan

**Status: not run yet.** The CI workflow runs gitleaks over the full history on every push. Run it once locally before submitting:

```bash
gitleaks detect --source . --redact
```

Also check that no real CSV exports or database dumps were ever committed (`git log --all --stat | grep -i -E "csv|dump|\.env"`).

## 5. What has not been verified

- The real model's accuracy and cost (section 2).
- The review screen in a real browser, and the frontend tests under Create React App's Jest. The review logic was unit tested and the files were syntax-checked, but `npm install` was not available where the screen was written.
- The Mongoose repository (`intake/mongoRepo.js`) against a real MongoDB. Tests use an in-memory copy of the same interface. Walk through DEMO.md once against the demo database.
- `seedDemo.js` against a real database. Its refusal rules were tested, and the "database name must contain demo" check runs only after connecting.
