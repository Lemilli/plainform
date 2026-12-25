# API contract

The agreement between the Django backend and the React frontend. Change this file first, then the code.

## Conventions

- All paths start with `/api`. JSON in and out, `snake_case` keys, UTC ISO 8601 timestamps, UUID ids.
- Login uses a Django session cookie. The app and the API share one origin, so there is no CORS and there are no tokens.
- Owner requests that change data send `X-CSRFToken`, taken from the `csrftoken` cookie. Sign-up and login are CSRF-checked too.
- Someone else's form returns `404`, the same as a missing one.
- Every error has this shape. `errors` maps a field or question id to a message.

```json
{ "code": "invalid_answers", "message": "Some answers need attention.", "errors": { "<question_id>": "Please enter a valid email." } }
```

- General codes: `400 invalid_json` or `invalid_request`, `401 not_authenticated`, `403 csrf_failed`, `404 not_found`, `405 method_not_allowed`, `413 too_large`, `415 unsupported_media_type`, `429 rate_limited`.

## Form document

The draft is Tiptap JSON. The title is a separate field, not part of the document.

```ts
type FormDoc = { type: "doc"; content: Block[] };

type Block =
  | { type: "paragraph"; attrs?: { show_if?: Condition }; content?: Inline[] }
  | { type: "heading"; attrs: { level: 1 | 2 | 3; show_if?: Condition }; content?: Inline[] }
  | { type: "horizontalRule" }
  | { type: "image"; attrs: { image_id: string; alt: string; show_if?: Condition } }
  | { type: "question"; attrs: QuestionAttrs; content?: PlainText[] }; // content is the question title

type PlainText = { type: "text"; text: string };
type Inline = (PlainText & { marks?: Mark[] }) | { type: "hardBreak" };
type Mark =
  | { type: "bold" | "italic" | "underline" }
  | { type: "link"; attrs: { href: string } }; // http, https or mailto only

type QuestionAttrs = {
  id: string; // UUID, never changes, new on duplicate or paste
  kind:
    | "short_text" | "long_text" | "single_choice" | "checkboxes" | "dropdown"
    | "number" | "email" | "date" | "rating" | "scale";
  required: boolean; // true for new questions
  placeholder: string; // "" for choices, date, rating and scale
  options: { id: string; label: string }[]; // [] unless single_choice, checkboxes or dropdown
  low_label?: string; // only for scale: what 0 means, up to 60 characters
  high_label?: string; // only for scale: what 10 means, up to 60 characters
  image_id?: string; // a picture between the title and the answer field
  image_alt?: string; // its description, up to 300 characters, only with image_id
  show_if?: Condition;
};
```

The server drops unknown attributes and rejects unknown block or mark types.
The public page renders this JSON with React components, never as raw HTML.

**Limits:** title 200 characters, document 256 KB, 100 questions, 50 options per question.

Optional attributes are stored only when they have a value: `null`, `""` and missing all mean "not set".

### Conditions

```ts
type Condition = {
  question_id: string; // an earlier question in the same form
  any_of: string[]; // 1 to 50 values
};
```

A block with a condition is shown only if that question is itself shown and its answer includes one of the values. The values are option ids for `single_choice`, `dropdown` and `checkboxes`, and numbers as text for `rating` and `scale`, such as `"0"`. Other kinds cannot be used in a condition. Each block has at most one condition.

- Drafts accept any well-formed condition, because its question may be deleted or moved while editing.
- Publishing requires that the question comes earlier, has a usable kind, and still has at least one of the values. Values that no longer exist are ignored. Otherwise the block's question id gets the message "The condition on this question no longer works. Change or remove it." Text and image blocks have no id, so for them the general message is "The condition on a text or picture no longer works. Change or remove it."
- The server works out what was shown. It ignores answers to hidden questions and does not require them.

### Pictures

`image_id` is the id of an uploaded picture (see Images). Drafts and versions accept any UUID. Descriptions (`alt`) are at most 300 characters.

The server stores `low_label` and `high_label` only for `scale`, and drops them for every other kind.

## Design

How a published form looks. The values are names, never raw CSS. The interface defines the actual colours and fonts.

```ts
type Design = {
  accent: "green" | "blue" | "violet" | "rose" | "orange" | "ink";
  background: "white" | "sand" | "mint" | "sky" | "blush" | "night";
  font: "plain" | "serif" | "rounded" | "mono";
  layout: "page" | "steps"; // all questions on one page, or one question at a time
  cover?: string; // id of an uploaded picture, stored only when set
  logo?: string; // id of an uploaded picture, stored only when set
};
// Default: { accent: "green", background: "white", font: "plain", layout: "page" }
```

The design belongs to the draft: it is saved with a revision, counts as an unpublished change, and is frozen with each version. The first four keys are required. `cover: null` and `logo: null` mean "not set". Anything else returns `422 invalid_design`.

## Answers

Keyed by question id. Unanswered questions are left out.

| Kind | Value | Rule |
|---|---|---|
| `short_text` | string | up to 500 characters |
| `long_text` | string | up to 5,000 characters |
| `email` | string | valid email |
| `number` | number | finite |
| `date` | string | `YYYY-MM-DD` |
| `rating` | whole number | 1 to 5 |
| `scale` | whole number | 0 to 10 |
| `single_choice`, `dropdown` | option id | must exist in that version |
| `checkboxes` | list of option ids | must exist, no repeats |

Text that is only spaces counts as empty.

## Auth

| Request | Body | Success | Errors |
|---|---|---|---|
| `GET /auth/me` | | `200 { user: User or null, demo_available: boolean }`, also sets the CSRF cookie | |
| `POST /auth/signup` | `{ email, password }` | `201 { user }`, logged in | `422 invalid_input` |
| `POST /auth/login` | `{ email, password }` | `200 { user }` | `400 invalid_credentials`, `429 rate_limited` |
| `POST /auth/demo` | | `200 { user }`, logged in to the demo account | `404` when no demo account is set up, `429 rate_limited` |
| `POST /auth/logout` | | `204` | |

`User = { id, email }`. Emails are compared without regard to case. Other owner endpoints return `401 not_authenticated` when logged out.

## Forms

```ts
type FormSummary = {
  id: string;
  title: string; // "" shows as "Untitled"
  status: "draft" | "published" | "closed";
  public_id: string; // link is /f/<public_id>
  response_count: number;
  new_response_count: number; // arrived since the owner last opened the responses
  updated_at: string;
};

type FormDetail = FormSummary & {
  draft_doc: FormDoc;
  design: Design;
  revision: number;
  has_unpublished_changes: boolean;
  published_at: string | null;
};
```

| Request | Body | Success | Errors |
|---|---|---|---|
| `GET /forms` | | `200 { items: FormSummary[] }`, last edited first | |
| `POST /forms` | `{ title?, draft_doc?, design? }`, used by templates | `201 FormDetail` | `422 invalid_document`, `422 invalid_design` |
| `GET /forms/:id` | | `200 FormDetail` | `404` |
| `PATCH /forms/:id` | `{ revision, title?, draft_doc?, design? }` | `200 { revision, updated_at, has_unpublished_changes }` | `409 stale_revision`, `422 invalid_document`, `422 invalid_design` |
| `DELETE /forms/:id` | | `204`, also deletes its responses | `404` |
| `POST /forms/:id/publish` | `{ revision }` | `200 FormDetail` | `409 stale_revision`, `422 invalid_form` |
| `POST /forms/:id/seen` | | `204`, sets `new_response_count` to 0 | `404` |
| `POST /forms/:id/availability` | `{ is_open: boolean }` | `200 FormDetail` | `409 not_published` |

- **Autosave:** the client sends the last revision it received. If the draft changed elsewhere, the server saves nothing and returns `409`. The client then offers to reload.
- **Repeated save:** if a reply gets lost, the client sends exactly the same save again. The server recognises it by revision and content and answers `200` without saving twice.
- **Publish checks:** at least one question, every question has a title, question ids are unique, and choice questions have at least one option with no blank or repeated labels.
- `has_unpublished_changes` is false until the form is first published.
- **Publishing** freezes the title, the document and the question list as a new version. The public link never changes. A closed form stays closed.

## Images

- **`POST /images`** (owner, CSRF): the body is the file itself, with `Content-Type: image/png` or `image/jpeg`. Returns `201 { id, width, height }`.
  - `415 unsupported_media_type` for other types, `413 too_large` above 2 MB, `422 invalid_image` if the content is not a real PNG or JPEG of the declared type or a side is longer than 4096 pixels, `409 image_limit` when the owner's pictures would exceed 100 files or 50 MB, `429 rate_limited`.
  - When a new picture would not fit, pictures that no draft or version of the owner uses, and that are older than an hour, are deleted first.
- **`GET /images/:id`** (public): the file. It never changes, so browsers may keep it for good.

The browser shrinks pictures before uploading, which also removes hidden data such as the place where a photo was taken.

## Public form (no login)

These endpoints ignore the session, so a logged-in owner is treated like any respondent.

**`GET /public/forms/:public_id`**

- `200 { status: "open", version_id, title, doc, design }`
- `200 { status: "closed", title, design }`
- `404` if missing, deleted or never published

**`POST /public/forms/:public_id/submissions`**

```json
{ "version_id": "...", "token": "<UUID made when the page opens>", "answers": {}, "website": "" }
```

- `201 { "ok": true }` when saved. Sending the same `token` again returns `200 { "ok": true }` and saves nothing new.
- `410 form_closed`, `422 invalid_answers`, `429 rate_limited`, `413` above 100 KB
- `website` is a hidden trap field. If it is filled in, the server returns `201` and saves nothing.
- Answers are checked against the version the person opened, even if the owner has published a newer one since.

## Responses

**`GET /forms/:id/responses?page=1`** (50 per page, newest first)

```ts
type ResponsesPage = {
  columns: { question_id: string; title: string; kind: string; removed: boolean }[];
  items: { id: string; submitted_at: string; answers: Record<string, string | number | string[]> }[];
  total: number;
  page: number;
  page_size: number;
};
```

- Choice answers arrive as labels, as they read in the version that was answered.
- Columns follow the current published order. Questions that were removed but have a place in older versions come last with `removed: true`.

**`GET /forms/:id/summary`**

```ts
type Summary = {
  total: number; // all responses
  questions: SummaryQuestion[]; // same order and "removed" rule as the columns above
};
type SummaryQuestion = {
  question_id: string;
  title: string;
  kind: string;
  removed: boolean;
  answered: number; // answers counted here
} & (
  | { type: "choices"; options: { label: string; count: number }[] } // single_choice, checkboxes, dropdown
  | { type: "steps"; average: number | null; counts: { value: number; count: number }[] } // rating 1-5, scale 0-10, every value listed
  | { type: "number"; average: number | null; min: number | null; max: number | null }
  | { type: "recent"; answers: string[] } // text, email and date: the 5 newest
);
```

- `title`, `kind` and option labels come from the newest version that has the question. Options that exist only in older versions follow, if anyone chose them.
- If a question changed kind, only answers that fit its newest `type` are counted. Ratings and scales never mix, because 4 of 5 is not 4 of 10.

**`DELETE /forms/:id/responses/:response_id`** returns `204`.

**`GET /forms/:id/responses.csv`** downloads every response in UTF-8, with the same columns. Text cells that could run as spreadsheet formulas are escaped.

## Data model

| Table | Fields |
|---|---|
| `User` | id, email (unique, case-insensitive), password hash |
| `Form` | id, owner, title, draft_doc, design, revision, public_id (random, unique), current_version (nullable), is_open, responses_seen_at (nullable), created_at, updated_at |
| `FormVersion` | id, form, number, title, doc, design, questions, published_at. Unique on form + number. Never edited. |
| `Submission` | id, form, version, token, answers, submitted_at. Unique on form + token. |
| `Image` | id, owner, content, content_type, width, height, size, created_at. Kept in the database, because the host has no lasting disk. |

## Frontend pages

| Path | Page |
|---|---|
| `/login`, `/signup` | Log in, sign up |
| `/` | My forms |
| `/forms/:id/edit` | Editor, with preview as an overlay |
| `/forms/:id/responses` | Responses |
| `/f/:public_id` | Public form |
