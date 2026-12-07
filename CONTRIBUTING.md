# Contributing

This is currently a single person project but were there to be contributors, this would be the rules and protocols. This is my first attempt at writing a contributions.md but using a few publicly available files and Claude have helped me to develop this.

## Ground rules

1. **No real data, ever.** Members' names, emails, phone numbers, addresses and photos must not appear in code, tests, screenshots, issues or commits. Use the fictional people in `backend/seed/demoMembers.js` (`@example.com` emails and `(555)010-01xx` phone numbers).
2. **No secrets.** Never commit `.env` files, API keys, tokens or connection strings. Add new settings to `backend/.env.example` with a placeholder value.
3. **The AI only proposes.** Nothing in the intake code may write to the database before an admin approves it. Keep that true, and keep a test that proves it.

## Getting set up

Follow [Setup](README.md#setup) in the README. Run `cd backend && npm test` before and after your change. It needs no database or API key.

## Making a change

- Branch from `main` and keep changes small and focused.
- Add or update tests next to the code you change. New roster-intake behavior needs a test in `backend/test/`, and new model scenarios belong in `backend/eval/cases.json`.
- Write clear commit messages that say *why*, for example `Block removal of admin accounts in intake` and not `fix`.
- Update the README or `docs/` if setup, behavior or limits change.

## Pull request checklist

- [ ] `cd backend && npm test` passes
- [ ] Only fictional data was added
- [ ] No keys, passwords or `.env` files
- [ ] Docs updated where needed
- [ ] If AI helped write the change, say so in the description and confirm you read and understood every line

## Reporting a security problem

Please do not open a public issue. Contact the repository owner directly.
