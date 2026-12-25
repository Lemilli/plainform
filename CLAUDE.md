# Plainform

A simplified Tally: sign in, build a form like a document, publish it, share the link, read the responses.

- `docs/api-contract.md` is the source of truth between backend and frontend. Change it first, then the code.
- `docs/plan.md` has the scope and what is deliberately left out. `docs/tally-research.md` explains the editor behaviour.

## Commands

- Start everything: `docker compose up`, then open http://localhost:5180 (API on 8010)
- Backend tests: `docker compose run --rm api pytest -q`
- Backend lint: `docker compose run --rm api sh -c "ruff check . && ruff format --check ."`
- Frontend, inside `frontend/`: `npm test`, `npm run build`
- Production image: `docker compose -f compose.prod.yml up --build`, then http://localhost:8020

## Conventions

- One origin, session cookies, CSRF header. No CORS, no tokens.
- Someone else's form is a 404, never a 403.
- Published versions are never edited. Question ids never change.
- User content is rendered through React components, never as raw HTML.
- Styling uses only the variables in `frontend/src/styles/tokens.css`.
- Never commit secrets. Values in the compose files are for local use only.
