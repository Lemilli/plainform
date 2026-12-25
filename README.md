# Plainform

**Forms you write like a document.** Type, press `/` to add a question, publish, and share the link. People answer on any device without an account.

**[Try it live](https://plainform.onrender.com)** and choose "Try the demo account". It runs on free hosting, so the first visit after a quiet time can take up to a minute.

![The editor, with a form open and the design panel beside it](docs/images/editor.png)

| Forms with a cover and logo | One question at a time | Answers as a summary |
|---|---|---|
| ![A form with a cover picture and logo on a phone](docs/images/phone.png) | ![A star rating question filling the screen](docs/images/steps.png) | ![Average rating and bar charts](docs/images/summary.png) |

## What it does

- **Editor:** ten question types, headings, text and pictures, with drag to reorder, undo and autosave
- **Follow-ups:** show a question or a text only for certain earlier answers
- **Design:** colours, backgrounds, fonts, a cover picture and a logo. Every colour combination is tested for readable contrast.
- **Two layouts:** the whole form on one page, or one question at a time
- **Sharing:** a link that never changes, and a QR code to print
- **Responses:** a table, a summary with charts, CSV download, and a marker for new ones
- **Safe editing:** changes stay private until you publish again, and old answers stay readable after a question changes
- **Templates** for sign-ups, feedback, orders, job applications, course evaluations and contact forms

## Run it

You need Docker.

```bash
docker compose up
```

Open http://localhost:5180. The first start downloads packages and can take a few minutes.

To run the production image instead:

```bash
docker compose -f compose.prod.yml up --build
```

Open http://localhost:8020.

## Test it

```bash
docker compose run --rm api pytest -q
```

```bash
cd frontend && npm ci && npm test && npm run build
```

## How it is built

Django and PostgreSQL serve an API and the built React app from a single Docker image. The editor is based on Tiptap.

```
backend/
  accounts/    sign-up and login
  forms/       documents, conditions, publishing, answers, summary, pictures
  config/      settings, errors, limits
frontend/src/
  editor/      the document editor
  form/        filling in a form
  design/      themes and the design panel
  templates/   ready-made forms
  summary/     charts and averages
docs/
  api-contract.md
```

Three ideas shape the code:

- **A form is one document**, stored as JSON, not a table of questions.
- **Publishing freezes a copy.** Answers always belong to the version that was answered.
- **Every save carries a revision number**, so an old tab cannot overwrite newer work.

## Deploy it

[render.yaml](render.yaml) sets up a free web service and database on Render: create a Blueprint from this repository. Without a GitHub connection in Render, later updates need **Manual Deploy**, and changes to `render.yaml` need **Manual sync**. Render's free database expires 30 days after it was created.

| Variable | Purpose |
|---|---|
| `SECRET_KEY`, `DATABASE_URL` | Required |
| `ALLOWED_HOSTS` | Host names, separated by commas. Render's own is added automatically. |
| `BEHIND_PROXY` | `1` when the host ends HTTPS in front of the app. Login fails there without it. |
| `PROXY_COUNT` | How many addresses the host adds to `X-Forwarded-For`. If it is wrong, visitors share one rate limit. |
| `DEMO_EMAIL`, `DEMO_PASSWORD` | Create a demo account with sample forms |
| `SECURE_COOKIES` | `0` only for plain HTTP on your own machine |
