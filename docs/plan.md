# MVP plan

**Goal:** a user logs in, creates a form by typing it like a document, publishes it, shares a link, people fill it in without an account, and the owner sees the responses.

**Stack:** Django, PostgreSQL, React with TypeScript, Docker. **Budget:** about 4 hours. **Interface:** English. **Repository:** public on GitHub.

Related files: [Tally research](tally-research.md), [API contract](api-contract.md), [design prompt](design-prompt.md).

## In the MVP

- Sign-up, login, and a demo account with sample data
- My forms: create, rename, delete, copy link, close and reopen
- Document editor: free text, headings, dividers, `/` menu, block menu, drag to reorder, autosave
- Ten question types: short answer, long answer, multiple choice, checkboxes, dropdown, rating, opinion scale, number, email, date
- Preview, publish, and republish without changing the link
- Public form that works on phones, with clear errors and a thank-you page
- Responses table, single response view, delete, CSV export
- Added after the first version worked: templates, form designs, one question at a time, answer summary

## Left out

| Feature | Why |
|---|---|
| Conditional logic | The strongest next step, but too large for this budget |
| File uploads | Needs file storage and abuse protection |
| Email verification, password reset, notifications | Needs an email provider |
| Logos, custom thank-you pages | Not needed to prove the main flow |
| Integrations, teams | Useful once people collect real responses |

## Steps

Steps 2, 3 and 4 run at the same time. The contract keeps them compatible.

| # | Step | Who | Done when |
|---|---|---|---|
| 1 | Project skeleton: Docker, Django, React, PostgreSQL, test setup, first commit | Claude | One command starts the app locally |
| 2 | Visual design from the design prompt | You, in Claude Design | Editor and public form are approved, then the rest |
| 3 | Backend: the whole API contract with tests | Subagent | Tests cover permissions, publishing, validation and CSV |
| 4 | Editor behaviour with plain styling | Claude | Typing, `/` menu, options, drag, undo, paste and autosave work |
| 5 | Remaining pages, connected to the API, with the approved design applied | Claude and one subagent | The main flow works in a browser |
| 6 | Demo data, empty and error states, phone layout | Claude | Every state in the design prompt exists |
| 7 | Independent review, then a full test on the production Docker image | Fresh subagent, then Claude | Serious findings are fixed |
| 8 | README, product description, session log export | Claude drafts, you edit | Ready to send, apart from the live link |
| 9 | Deployment | Together, with your Render account | A new visitor can complete the main flow online |

**Halfway check at 2 hours:** if the editor is not solid, cut drag to reorder first, then the text toolbar. The main flow is never cut.

## Main risks

1. **The editor takes over the project.** It starts right after the skeleton, before any styling, and has the cut list above.
2. **The design arrives late or does not fit.** Behaviour is built without it, and all styling goes through CSS variables. If the design is late, the app ships with a simple style of its own.
3. **Leaving deployment to the end hides problems.** The same production Docker image is run and tested locally from step 1. Step 9 still needs its own time.
4. **Answers get mixed up after a form changes.** Published versions are frozen and question ids never change.
5. **Public forms attract spam or bad data.** The server checks every answer and limits size and request rate.
6. **Several reviewers share the demo account.** Outdated saves are refused, and the sample form is restored if deleted.
7. **Secrets end up in the session logs.** Passwords and database addresses never go in the chat. Logs are checked before sending.

## Decided along the way

- **Hosting:** Render's free tier with Render's own free database, which expires 30 days after it was created (decided on 25 December 2026).
- **Name:** "Plainform" is a placeholder. Check that it is free to use before launch.
