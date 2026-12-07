# Company A+ Roster, Announcements and Calendar Platform

A login-protected web app for an organization whose member roster changes constantly. It manages the roster, publishes announcements and shows calendar events. The final-project addition is **AI-assisted roster intake**: an admin pastes an informal message ("Priya Shah joined, priya@example.com"), the AI *proposes* structured changes, and **nothing is saved until the admin reviews and approves it**.

- **Repository:** https://github.com/chadkaplandev/companyaplus
- **Production site:** https://coaplus.org (login required, holds real member data, not open to the public)
- **Demo site (fictional data):** `https://companyaplus-pm8a.netlify.app/`
- **Course:** CEN 4010 Principles of Software Engineering, Final Project. Full design write-up: the Solution Design Report (PDF).

> Every name, email and phone number in this repository, its tests and its demo is **fictional**. No real member data, credentials or keys are committed. See [Sample data](#sample-data).
cd back
## How the AI intake works

```mermaid
flowchart LR
  A[Admin pastes text] --> B[Roster Update tab]
  B -->|login token| C[POST /api/intake/propose]
  C -->|pasted text only| D[AI Intake Service]
  D <--> E[(LLM API)]
  D --> F{Schema valid?}
  F -- no --> X[Error shown. Nothing proposed]
  F -- yes --> G[Match names to roster in code]
  G --> H[Proposals with flags]
  H --> B
  B -->|admin approves, edits or rejects each item| I[POST /api/intake/apply]
  I --> J[Server re-validates every item]
  J --> K[(Members)]
  J --> L[(Audit log)]
```

Key design points (each is covered by automated tests, see [docs/VALIDATION.md](docs/VALIDATION.md)):

| Concern | What the code does | Requirement |
|---|---|---|
| Human authority | `propose` never writes. `apply` writes only items the admin approved, one by one. | FR-9, FR-10, NFR-3 |
| Never guess | The model **never sees the roster**. Plain code matches names. Two matches means "ambiguous", zero means "not found", and either way the admin must choose. | FR-7, NFR-1 |
| Untrusted output | The model must call one tool. Its answer is checked against a strict schema. Unknown fields (such as `role`) or too many removals reject the whole answer. | FR-6, FR-12 |
| Untrusted input | Pasted text is wrapped as data. Even if the model is fooled, the schema, field allow-list and approval step still stand. | T-7 |
| Accountability | Every approved or rejected item is logged with approver and time. The log entry is written *before* the change, and if it cannot be written the change is not made. Removals keep a full snapshot. | FR-11 |
| Access control | Valid login, admin role, and a fresh database check that the user is still an admin. | NFR-2 |
| Reliability | 25 s timeout, one retry for temporary errors. If the AI is down the admin sees a clear message and the Members tab still works. | NFR-4 |
| Cost | 4,000-character input cap, 10 requests per minute per admin, capped output size, token usage reported on every request. | NFR-7 |
| Safety rails | Intake cannot touch `role`, passwords or pictures, cannot remove admins or yourself, and refuses more than 3 removals in one message. | NFR-3 |

## Features

| Area | Features |
|---|---|
| Access | Email and password login, password reset by email, admin and member roles, last-login tracking |
| Roster | Member cards with contact details, search, CSV import with preview, mailing-list tool, add/edit/delete by hand |
| Announcements | Rich-text editor, inline pictures, PDF and image attachments |
| Calendar | Month view, events, RSVPs (yes / maybe / no) |
| **AI roster intake** | Paste text, review before/after, approve / edit / reject per item, audit log |

## Architecture

| Component | Technology | Notes |
|---|---|---|
| Front end | React (Create React App), Tailwind, TipTap | `frontend/`, hosted on Netlify |
| API | Node.js, Express | `backend/server.js`, JWT login |
| Database | MongoDB (Mongoose) | members, events, announcements, attachments, `RosterAudit` |
| AI Intake Service | Plain `fetch` to the Anthropic Messages API | `backend/intake/`, no extra dependencies, key stays on the server |

Repository layout:

```text
backend/
  server.js              Express app and the original routes
  intake/                AI roster intake (see below)
    aiClient.js            talks to the model (forced tool call, timeout, retry)
    schema.js              strict check of the model's answer
    matching.js            name matching in plain code
    proposals.js           builds proposals and flags
    apply.js               re-validates and applies approved items, writes audit
    router.js              /api/intake endpoints, rate limit, admin checks
    mongoRepo.js           the only intake code that touches MongoDB
  middleware/auth.js     login and admin checks
  seed/demoMembers.js    fictional people used by seed, tests and evaluation
  scripts/               seedDemo.js, evalLive.js
  eval/                  20 fixed test messages and the checker
  test/ testkit/         automated tests and their fakes
frontend/src/
  components/RosterUpdatePanel.js   the Roster Update tab
  intakeHelpers.js                  review logic (unit tested)
docs/                    VALIDATION.md, DEMO.md, AI_ASSISTANCE.md
```

## Prerequisites

- Node.js 20 or newer and npm
- A MongoDB database (a free Atlas cluster works). Use a **separate** database for demos.
- Optional: an Anthropic API key for the AI intake feature. Without one, everything else still works.

## Setup

```bash
git clone https://github.com/chadkaplandev/companyaplus.git
cd companyaplus

# back end
cd backend
npm install
cp .env.example .env        # then fill in MONGODB_URI and JWT_SECRET (and ANTHROPIC_API_KEY for the AI feature)

# front end (new terminal)
cd frontend
npm install
cp .env.example .env        # optional, defaults to http://localhost:5000/api
```

### Configuration

All settings are environment variables. See [`backend/.env.example`](backend/.env.example) and [`frontend/.env.example`](frontend/.env.example).

| Variable | Where | Required | Purpose |
|---|---|---|---|
| `MONGODB_URI` | backend | yes | Database connection |
| `JWT_SECRET` | backend | yes | Signs login tokens. The server warns loudly if it is missing. |
| `FRONTEND_URL` | backend | no | Used in password-reset links |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME` | backend | no | Reset emails. Without them the link is printed in the server log. |
| `ANTHROPIC_API_KEY` | backend | for AI | Server-side only, never sent to the browser |
| `ANTHROPIC_MODEL` | backend | no | Overrides the default model in `intake/config.js` |
| `REACT_APP_API_URL` | frontend | no | Backend address |

## Run

```bash
cd backend  && npm run dev     # API on http://localhost:5000
cd frontend && npm start       # site on http://localhost:3000
```

The very first admin is created once with `POST /api/setup/admin` (it disables itself after that). Or load the [demo data](#sample-data).

## Test

```bash
cd backend && npm test         # one command, about a second
```

No database, network or API key is needed. The tests run a real Express app with the real login checks, an in-memory roster and a fake model. They cover test cases T-1 to T-12 from the report, plus access control, rate limiting, limits and failure handling.

```bash
cd frontend && npm test -- --watchAll=false   # review-screen logic and sign-in smoke test
```

**What the tests do and do not prove.** They prove the server handles whatever the model returns (good, wrong, malicious or missing) safely. They do **not** prove the real model extracts the right changes. That is measured separately:

```bash
cd backend && ANTHROPIC_API_KEY=... npm run eval:live              # 20 fictional messages, 3 runs each
cd backend && npm run eval:live -- --mock                          # checks the script itself, no network
```

Results and how to read them: [docs/VALIDATION.md](docs/VALIDATION.md).

## Sample data

`backend/seed/demoMembers.js` holds 12 fictional people (two named Sam, one with an accented name, one admin). To load them into a **demo** database:

```bash
cd backend
MONGODB_URI="mongodb+srv://.../companyaplus-demo" \
SEED_CONFIRM=I_UNDERSTAND_THIS_DELETES_DATA \
DEMO_ADMIN_PASSWORD="choose-something-long" \
npm run seed:demo
```

The script **deletes everything** in the database it connects to, so it refuses to run unless the database name contains `demo`. Then log in as `demo-admin@example.com` and follow [docs/DEMO.md](docs/DEMO.md) for a walkthrough of the normal and exception paths.

Never put real member data in tests, demos, screenshots or commits.

## Known limitations

- English only. Accuracy depends on how clearly the text is written.
- Needs an external AI service. When it is down, roster changes are made by hand.
- Names are matched exactly (ignoring case and accents). There is no fuzzy matching, so a misspelled name is reported as "not found".
- The roster has no "group" field, so details like "moved to the Tuesday group" are shown to the admin as a note and not saved.
- The audit log records applied and rejected items, not the pasted text (only a hash of it).
- Live-model accuracy and cost: see the status in [docs/VALIDATION.md](docs/VALIDATION.md).
- Out of scope: an open-ended chatbot over the roster, automatic announcements, historical import, and hosting or authentication changes.

## AI assistance

AI helped build and test this project. What it produced, what was verified and what remains the author's responsibility is recorded in [docs/AI_ASSISTANCE.md](docs/AI_ASSISTANCE.md). In the product itself the AI only proposes. An admin approves every change.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md). Released under the [MIT License](LICENSE).
