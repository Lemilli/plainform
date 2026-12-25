# Plainform

A small form builder that works like a document. You type a form or start from a template, press `/` to add questions, choose a design, publish it and share the link. Anyone can answer without an account, on one page or one question at a time. The answers show up as a table and as a summary with charts.

**Try it:** https://plainform.onrender.com. Choose "Try the demo account". It runs on free hosting, so the first visit after a quiet time can take up to a minute.

It is a simplified take on [Tally](https://tally.so), built as an MVP. "Plainform" is a working name.

- What it is and why it is built this way: [docs/product-description.md](docs/product-description.md)
- Plan and scope: [docs/plan.md](docs/plan.md)
- API contract: [docs/api-contract.md](docs/api-contract.md)

## Run it

You need Docker.

```bash
docker compose up
```

Open http://localhost:5180 and choose **Try the demo account**, or sign up. The first start downloads packages and can take a few minutes.

To run the production image instead, where one container serves everything:

```bash
docker compose -f compose.prod.yml up --build
```

Open http://localhost:8020. This setup keeps no data once its containers are removed.

## Test it

```bash
docker compose run --rm api pytest -q
```

```bash
cd frontend && npm ci && npm test && npm run build
```

GitHub Actions runs the same checks on every push to `main`.

## How it is built

| Part | Technology |
|---|---|
| API | Django 6.1, Django REST Framework, PostgreSQL 17 |
| Interface | React 19, TypeScript, Vite, Tiptap for the editor |
| Delivery | One Docker image: Django serves the API and the built interface |

```
backend/
  accounts/   sign-up, login, demo login
  forms/      documents, publishing, public forms, responses, CSV
  config/     settings, errors, size and rate limits
frontend/src/
  editor/     document editor, question block, menus, autosave
  form/       filling in a form, used by the public page and the preview
  design/     colours, backgrounds, fonts and the design panel
  templates/  ready-made forms
  summary/    charts and averages per question
  pages/      one file per page
```

Three decisions shape most of the code:

- **A form is a document.** The draft is stored as one JSON document, not as a table of questions.
- **Publishing makes a frozen copy.** Edits stay private until the next publish, and old answers stay readable after a question changes.
- **Every save carries a revision number.** If the same form is open in two tabs, the older tab cannot overwrite the newer one.

## Deploy it

[render.yaml](render.yaml) describes a free Render service with a free database. Create a Blueprint from this repository and Render sets up both, including the secrets. The demo password is then shown in the service's environment settings.

Without a GitHub connection in Render, updates don't deploy by themselves. Choose **Manual Deploy**, then **Deploy latest commit**. After a change to `render.yaml`, use **Manual sync** on the Blueprint page.

Render's free database expires 30 days after it is created. To keep the data, upgrade it or point `DATABASE_URL` to another PostgreSQL server.

## Settings

| Variable | Purpose |
|---|---|
| `SECRET_KEY` | Required. A long random value. |
| `DATABASE_URL` | Required. A PostgreSQL address. |
| `ALLOWED_HOSTS` | Host names, separated by commas. Render's own host name is added automatically. |
| `BEHIND_PROXY` | Set to `1` when the host ends HTTPS in front of the app, as most platforms do. Without it, login and saving fail there. |
| `PROXY_COUNT` | How many addresses the host adds to `X-Forwarded-For`. Default `1`. If it is wrong, visitors share one rate limit. |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | Creates the demo account with sample forms on start. |
| `SECURE_COOKIES` | On by default. Set to `0` only for plain HTTP on your own machine. |
| `PORT` | Default `8000`. |

The container applies database migrations when it starts. `GET /api/health` answers without using the database, so an uptime monitor does not keep the database awake.
