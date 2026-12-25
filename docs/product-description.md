# Plainform: product description

## What it is

Plainform is a form builder for people who run small businesses, courses or events. You write a form the way you write a document, publish it and send a link. People answer on any device without an account, and you read the answers in a table or download them as CSV.

It is a simplified version of Tally.

## How it works

1. Sign up, or use the demo account.
2. Create a form. Type a title and some text, and press `/` to add a question.
3. Preview it, then publish it.
4. Share the link.
5. Read the responses in the app or download them.

You can keep editing after publishing. Changes stay private until you publish again, and the link stays the same.

## Which features I chose, and why

I started from one question: what does it take for someone to get a real answer from a real person? Everything on that path is in. Everything else is out.

- **A document editor instead of a panel builder.** This is what makes Tally feel different, so it got the most time. It was also the main risk, so it was built first.
- **Seven question types:** short answer, long answer, multiple choice, checkboxes, number, email and date. They cover most feedback, sign-up and order forms.
- **Preview and explicit publishing.** Nobody sees half-finished changes.
- **Responses that survive edits.** If you rename or remove a question, earlier answers stay readable. Removed questions are marked.
- **Autosave that doesn't lose work.** It retries after a lost connection, and warns you if the form changed in another tab.
- **Closing a form, deleting a response, CSV export.** Small features that owners need soon after the first answer arrives.

Before building, I used Tally as a guest and noted what to copy and what to avoid. For example, pressing Enter after a multiple choice title in Tally adds a loose line of text above the options. In Plainform it takes you to the first option. The notes are in [tally-research.md](tally-research.md).

## What I left out

- **Payments and plans**, as the assignment asked.
- **Conditional logic and pages.** Valuable, but each needs its own editor and testing.
- **File uploads.** They need storage and protection against abuse.
- **Email verification, password reset and notifications.** They need an email provider. For now, a forgotten password can't be recovered.
- **Themes, integrations and teams.** Not needed to show that the idea works.

## Known limits

- Rate limits are counted per server process and start again after a restart.
- Everyone who uses the demo account shares it and can see each other's forms. The sample forms come back if they are deleted, after the next restart.

## What I would add next

1. **Email notifications and password reset**, because owners need to know when an answer arrives.
2. **Conditional logic**, the most common reason to outgrow a simple form.
3. **An answer summary** with counts per option, so owners don't need a spreadsheet for simple questions.
4. **File uploads.**
5. **Themes and a logo**, so a form looks like it belongs to the business.
